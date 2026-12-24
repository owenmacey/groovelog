import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { albumEntries, ratings } from "@groovelog/db";
import type { DB } from "@groovelog/db";

/**
 * What members as a whole think of an album or track.
 *
 * Only published entries count. An album's rating lives on the entry (`overallRating`), not in
 * `ratings`; a track's rating lives in `ratings`, tied to the entry it was given in. Drafts, and
 * old track ratings that never belonged to an entry, are left out.
 */

export type RatingStats = { avgRating: number | null; ratingCount: number };
type TargetType = "album" | "track";

export const NO_RATINGS: RatingStats = { avgRating: null, ratingCount: 0 };

const ratedAlbum = and(eq(albumEntries.status, "published"), isNotNull(albumEntries.overallRating));
const ratedTrack = and(eq(albumEntries.status, "published"), eq(ratings.targetType, "track"));

/** Average and number of ratings for each id. Ids nobody has rated aren't in the map. */
export async function getRatingStats(db: DB, type: TargetType, ids: string[]): Promise<Map<string, RatingStats>> {
  if (ids.length === 0) return new Map();
  const rows =
    type === "album"
      ? await db
          .select({
            id: albumEntries.albumId,
            avgRating: sql<number>`AVG(${albumEntries.overallRating})::float`,
            ratingCount: sql<number>`COUNT(*)::int`,
          })
          .from(albumEntries)
          .where(and(ratedAlbum, inArray(albumEntries.albumId, ids)))
          .groupBy(albumEntries.albumId)
      : await db
          .select({
            id: ratings.targetId,
            avgRating: sql<number>`AVG(${ratings.rating})::float`,
            ratingCount: sql<number>`COUNT(*)::int`,
          })
          .from(ratings)
          .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
          .where(and(ratedTrack, inArray(ratings.targetId, ids)))
          .groupBy(ratings.targetId);
  return new Map(rows.map(({ id, ...stats }) => [id, stats]));
}

/** One member's own published rating for each id. */
export async function getUserRatings(
  db: DB,
  userId: string | undefined,
  type: TargetType,
  ids: string[]
): Promise<Map<string, number>> {
  if (!userId || ids.length === 0) return new Map();
  const rows =
    type === "album"
      ? await db
          .select({ id: albumEntries.albumId, rating: albumEntries.overallRating })
          .from(albumEntries)
          .where(and(ratedAlbum, eq(albumEntries.userId, userId), inArray(albumEntries.albumId, ids)))
      : await db
          .select({ id: ratings.targetId, rating: ratings.rating })
          .from(ratings)
          .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
          .where(and(ratedTrack, eq(ratings.userId, userId), inArray(ratings.targetId, ids)));
  return new Map(rows.flatMap((r) => (r.rating === null ? [] : [[r.id, r.rating] as const])));
}

/** How many members gave each rating (1–10). Ratings nobody gave are left out. */
export async function getRatingDistribution(
  db: DB,
  type: TargetType,
  id: string
): Promise<{ rating: number; count: number }[]> {
  if (type === "album") {
    const rows = await db
      .select({ rating: albumEntries.overallRating, count: sql<number>`COUNT(*)::int` })
      .from(albumEntries)
      .where(and(ratedAlbum, eq(albumEntries.albumId, id)))
      .groupBy(albumEntries.overallRating);
    return rows.flatMap((r) => (r.rating === null ? [] : [{ rating: r.rating, count: r.count }]));
  }
  return db
    .select({ rating: ratings.rating, count: sql<number>`COUNT(*)::int` })
    .from(ratings)
    .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
    .where(and(ratedTrack, eq(ratings.targetId, id)))
    .groupBy(ratings.rating);
}
