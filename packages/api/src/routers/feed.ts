import { z } from "zod";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { albumEntries, entryComments, ratings, tracks, users } from "@groovelog/db";
import { router, publicProcedure } from "../trpc";
import { publicUserColumns } from "../lib/public-user";

/** This many albums rated in one sitting, with nothing written about them, share a post. */
const GROUP_FROM = 3;
/** A longer break than this starts a new sitting. Not calendar days: those would split someone's evening at midnight. */
const SITTING_GAP = sql.raw("interval '6 hours'");
/** Covers shown in a shared post; the page links to the rest. */
const GROUP_SHOWN = 12;

export const feedRouter = router({
  /**
   * Published entries, newest first: from people the viewer follows, or from everyone. Someone
   * rating several albums in a row gets one post for all of them; anything with a review always
   * gets its own. Reads the entries themselves, so editing one doesn't send it back to the top.
   */
  list: publicProcedure
    .input(
      z.object({
        scope: z.enum(["following", "everyone"]),
        limit: z.number().int().min(1).max(30).default(15),
        cursor: z.number().int().min(0).optional(), // offset
      })
    )
    .query(async ({ input, ctx }) => {
      const viewerId = ctx.session?.user.id ?? null;
      const offset = input.cursor ?? 0;
      if (input.scope === "following" && !viewerId) return { items: [], nextCursor: undefined };

      const whose =
        input.scope === "following"
          ? sql`and ae.user_id <> ${viewerId} and ae.user_id in (select following_id from follows where follower_id = ${viewerId})`
          : sql``;

      // First work out the posts, so that a page is a number of posts however many albums they hold.
      const posts = await ctx.db
        .select({ ids: sql<string[]>`p.ids`, count: sql<number>`p.count` })
        .from(
          sql`(
            with entries as (
              select ae.id, ae.user_id, ae.overall_rating as rating,
                coalesce(ae.published_at, ae.created_at) as at,
                (ae.overall_rating is null or trim(coalesce(ae.review_body, '')) <> '') as alone
              from album_entries ae
              where ae.status = 'published' ${whose}
            ),
            breaks as (
              select *, case when at - lag(at) over (partition by user_id, alone order by at, id) <= ${SITTING_GAP} then 0 else 1 end as starts
              from entries
            ),
            sittings as (
              select *, sum(starts) over (partition by user_id, alone order by at, id) as sitting from breaks
            ),
            sized as (
              select *, count(*) over (partition by user_id, alone, sitting) as size from sittings
            )
            select json_agg(id order by rating desc nulls last, at desc, id) as ids, count(*)::int as count, max(at) as at, max(id) as last_id
            from sized
            group by user_id, case when alone or size < ${GROUP_FROM} then id else 'sitting ' || sitting end
          ) p`
        )
        .orderBy(sql`p.at desc, p.last_id desc`)
        .limit(input.limit + 1)
        .offset(offset);

      const page = posts.slice(0, input.limit);
      const wanted = page.flatMap((p) => p.ids.slice(0, GROUP_SHOWN));
      if (wanted.length === 0) return { items: [], nextCursor: undefined };

      const commentLikes = sql<number>`(select count(*)::int from comment_likes cl where cl.comment_id = ${entryComments.id})`;
      const [found, trackRatings, topComments] = await Promise.all([
        ctx.db.query.albumEntries.findMany({
          where: inArray(albumEntries.id, wanted),
          columns: { id: true, overallRating: true, reviewBody: true, publishedAt: true },
          extras: {
            // entry_likes is named by hand: inside this query Drizzle points every column object at album_entries.
            commentCount: sql<number>`(select count(*)::int from entry_comments ec where ec.entry_id = ${albumEntries.id} and ec.hidden_at is null and ec.deleted_at is null)`.as("comment_count"),
            likeCount: sql<number>`(select count(*)::int from entry_likes el where el.entry_id = ${albumEntries.id})`.as("like_count"),
            isLiked: sql<boolean>`exists (select 1 from entry_likes el where el.entry_id = ${albumEntries.id} and el.user_id = ${viewerId}::text)`.as("is_liked"),
          },
          with: {
            user: { columns: publicUserColumns },
            favouriteTrack: { columns: { title: true } },
            album: {
              columns: { spotifyId: true, title: true, coverUrl: true },
              with: { artist: { columns: { name: true } } },
            },
          },
        }),
        ctx.db
          .select({ entryId: ratings.albumEntryId, id: tracks.id, title: tracks.title, rating: ratings.rating })
          .from(ratings)
          .innerJoin(tracks, eq(tracks.id, ratings.targetId))
          .where(
            and(eq(ratings.targetType, "track"), inArray(ratings.albumEntryId, page.filter((p) => p.count === 1).flatMap((p) => p.ids)))
          )
          .orderBy(asc(tracks.discNumber), asc(tracks.trackNumber)),
        // One comment to show on each post: the most liked, or the newest when it's a tie. Replies don't make sense alone.
        ctx.db
          .selectDistinctOn([entryComments.entryId], {
            entryId: entryComments.entryId,
            id: entryComments.id,
            body: entryComments.body,
            createdAt: entryComments.createdAt,
            likeCount: commentLikes.as("likes"),
            username: users.username,
            displayName: users.displayName,
          })
          .from(entryComments)
          .innerJoin(users, eq(users.id, entryComments.userId))
          .where(
            and(
              inArray(entryComments.entryId, wanted),
              isNull(entryComments.parentId),
              isNull(entryComments.hiddenAt),
              isNull(entryComments.deletedAt)
            )
          )
          .orderBy(entryComments.entryId, desc(commentLikes), desc(entryComments.createdAt), desc(entryComments.id)),
      ]);

      const topComment = new Map(topComments.map(({ entryId, ...comment }) => [entryId, comment]));
      const entries = found.map((e) => ({ ...e, topComment: topComment.get(e.id) ?? null }));
      const byId = new Map(entries.map((e) => [e.id, e]));
      const items = page.map((post) => {
        const found = post.ids.flatMap((id) => byId.get(id) ?? []);
        const first = found[0];
        if (!first) return null;
        if (post.count === 1) {
          const rated = trackRatings.filter((t) => t.entryId === first.id).map(({ entryId: _entryId, ...t }) => t);
          return { kind: "entry" as const, id: first.id, entry: { ...first, tracks: rated } };
        }
        return {
          kind: "group" as const,
          id: first.id,
          user: first.user,
          count: post.count,
          publishedAt: found.reduce<Date | null>((latest, e) => (e.publishedAt && (!latest || e.publishedAt > latest) ? e.publishedAt : latest), null),
          entries: found.map(({ id, overallRating, album, isLiked, likeCount, commentCount, topComment }) => ({ id, overallRating, album, isLiked, likeCount, commentCount, topComment })),
        };
      });

      return { items: items.filter((item) => item !== null), nextCursor: posts.length > input.limit ? offset + input.limit : undefined };
    }),
});
