import { and, eq, gt, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { albumEntries, commentLikes, entryComments, entryLikes, follows, users } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { listActivitySchema, seenActivitySchema } from "@groovelog/validators";
import { protectedProcedure, router } from "../trpc";
import { publicUserColumns } from "../lib/public-user";

type Kind = "comment" | "reply" | "entryLike" | "commentLike" | "follow";

/**
 * Everything other people have done that involves you, read straight from the likes, comments and follows
 * themselves. Nothing is stored twice, so whatever is undone or deleted leaves this list too.
 */
function activityFor(db: DB, me: string, since?: Date) {
  const kind = (value: SQL) => sql<Kind>`${value}`.as("kind");
  const none = (name: string) => sql<string | null>`null::text`.as(name);
  const published = eq(albumEntries.status, "published");
  const shown = and(isNull(entryComments.hiddenAt), isNull(entryComments.deletedAt));

  return unionAll(
    db
      .select({
        kind: kind(sql`case when ${entryComments.replyToUserId} = ${me} then 'reply' else 'comment' end`),
        at: sql<Date>`${entryComments.createdAt}`.mapWith(entryComments.createdAt).as("at"),
        actorId: sql<string>`${entryComments.userId}`.as("actor_id"),
        entryId: sql<string | null>`${entryComments.entryId}`.as("entry_id"),
        commentId: sql<string | null>`${entryComments.id}`.as("comment_id"),
      })
      .from(entryComments)
      .innerJoin(albumEntries, eq(albumEntries.id, entryComments.entryId))
      .where(
        and(
          published,
          shown,
          ne(entryComments.userId, me),
          or(eq(albumEntries.userId, me), eq(entryComments.replyToUserId, me)),
          since && gt(entryComments.createdAt, since)
        )
      ),
    db
      .select({
        kind: kind(sql`'entryLike'`),
        at: sql<Date>`${entryLikes.createdAt}`.mapWith(entryLikes.createdAt).as("at"),
        actorId: sql<string>`${entryLikes.userId}`.as("actor_id"),
        entryId: sql<string | null>`${entryLikes.entryId}`.as("entry_id"),
        commentId: none("comment_id"),
      })
      .from(entryLikes)
      .innerJoin(albumEntries, eq(albumEntries.id, entryLikes.entryId))
      .where(and(published, eq(albumEntries.userId, me), ne(entryLikes.userId, me), since && gt(entryLikes.createdAt, since))),
    db
      .select({
        kind: kind(sql`'commentLike'`),
        at: sql<Date>`${commentLikes.createdAt}`.mapWith(commentLikes.createdAt).as("at"),
        actorId: sql<string>`${commentLikes.userId}`.as("actor_id"),
        entryId: sql<string | null>`${entryComments.entryId}`.as("entry_id"),
        commentId: sql<string | null>`${entryComments.id}`.as("comment_id"),
      })
      .from(commentLikes)
      .innerJoin(entryComments, eq(entryComments.id, commentLikes.commentId))
      .innerJoin(albumEntries, eq(albumEntries.id, entryComments.entryId))
      .where(and(published, shown, eq(entryComments.userId, me), ne(commentLikes.userId, me), since && gt(commentLikes.createdAt, since))),
    db
      .select({
        kind: kind(sql`'follow'`),
        at: sql<Date>`${follows.createdAt}`.mapWith(follows.createdAt).as("at"),
        actorId: sql<string>`${follows.followerId}`.as("actor_id"),
        entryId: none("entry_id"),
        commentId: none("comment_id"),
      })
      .from(follows)
      .where(and(eq(follows.followingId, me), since && gt(follows.createdAt, since)))
  );
}

async function seenAt(db: DB, me: string) {
  const user = await db.query.users.findFirst({ where: eq(users.id, me), columns: { activitySeenAt: true } });
  return user?.activitySeenAt ?? new Date();
}

export const activityRouter = router({
  /** For the dot in the top bar. */
  hasNew: protectedProcedure.query(async ({ ctx }) => {
    const rows = await activityFor(ctx.db, ctx.user.id, await seenAt(ctx.db, ctx.user.id)).limit(1);
    return rows.length > 0;
  }),

  list: protectedProcedure.input(listActivitySchema).query(async ({ input, ctx }) => {
    const me = ctx.user.id;
    const asOf = new Date();
    const offset = input.cursor ?? 0;
    const [seen, rows] = await Promise.all([
      seenAt(ctx.db, me),
      activityFor(ctx.db, me)
        .orderBy(sql`at desc, kind, actor_id, comment_id`)
        .limit(input.limit + 1)
        .offset(offset),
    ]);
    const page = rows.slice(0, input.limit);

    const actorIds = Array.from(new Set(page.map((r) => r.actorId)));
    const entryIds = Array.from(new Set(page.flatMap((r) => r.entryId ?? [])));
    const commentIds = Array.from(new Set(page.flatMap((r) => r.commentId ?? [])));
    const followerIds = page.filter((r) => r.kind === "follow").map((r) => r.actorId);
    const [actors, entries, comments, followed] = await Promise.all([
      actorIds.length ? ctx.db.query.users.findMany({ where: inArray(users.id, actorIds), columns: publicUserColumns }) : [],
      entryIds.length
        ? ctx.db.query.albumEntries.findMany({
            where: inArray(albumEntries.id, entryIds),
            columns: { id: true, userId: true },
            with: { user: { columns: { displayName: true } }, album: { columns: { title: true, coverUrl: true } } },
          })
        : [],
      commentIds.length
        ? ctx.db.query.entryComments.findMany({ where: inArray(entryComments.id, commentIds), columns: { id: true, body: true } })
        : [],
      followerIds.length
        ? ctx.db.query.follows.findMany({
            where: and(eq(follows.followerId, me), inArray(follows.followingId, followerIds)),
            columns: { followingId: true },
          })
        : [],
    ]);

    return {
      items: page.flatMap((r) => {
        const actor = actors.find((a) => a.id === r.actorId);
        const entry = entries.find((e) => e.id === r.entryId);
        const comment = comments.find((c) => c.id === r.commentId);
        // Deleted between the two reads.
        if (!actor || (r.entryId && !entry) || (r.commentId && !comment)) return [];
        return {
          key: [r.kind, r.actorId, r.commentId ?? r.entryId ?? ""].join(":"),
          kind: r.kind,
          at: r.at,
          isNew: r.at > seen,
          actor,
          entry: entry
            ? { id: entry.id, title: entry.album.title, coverUrl: entry.album.coverUrl, isMine: entry.userId === me, by: entry.user.displayName }
            : null,
          comment: comment ?? null,
          /** For someone who followed you: whether you follow them back. */
          isFollowing: followed.some((f) => f.followingId === r.actorId),
        };
      }),
      asOf,
      nextCursor: rows.length > input.limit ? offset + input.limit : undefined,
    };
  }),

  /** Everything up to `asOf` has been on screen. Never moves backwards, or past now. */
  seen: protectedProcedure.input(seenActivitySchema).mutation(async ({ input, ctx }) => {
    const asOf = new Date(Math.min(input.asOf.getTime(), Date.now()));
    await ctx.db
      .update(users)
      .set({ activitySeenAt: asOf })
      .where(and(eq(users.id, ctx.user.id), sql`${users.activitySeenAt} < ${asOf.toISOString()}`));
    return { ok: true };
  }),
});
