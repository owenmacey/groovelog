import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { albumEntries, commentLikes, entryComments } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { createCommentSchema, deleteCommentSchema, editCommentSchema, likeCommentSchema, listCommentsSchema } from "@groovelog/validators";
import { publicProcedure, protectedProcedure, router } from "../trpc";
import { checkContent, hasLink } from "../lib/moderation";
import { publicUserColumns } from "../lib/public-user";

const MINUTE = 60_000;
/** How many comments one person can post in a stretch of time. */
const LIMITS = [
  { max: 5, within: 10 * MINUTE, wait: "Try again in a few minutes." },
  { max: 50, within: 24 * 60 * MINUTE, wait: "Try again tomorrow." },
];

/** Comments live on published entries. When an entry goes back to being a draft, only its owner still sees them. */
async function findEntry(db: DB, entryId: string, viewerId: string | null) {
  const entry = await db.query.albumEntries.findFirst({
    where: eq(albumEntries.id, entryId),
    columns: { id: true, userId: true, status: true },
  });
  if (!entry || (entry.status !== "published" && entry.userId !== viewerId)) throw new TRPCError({ code: "NOT_FOUND" });
  return entry;
}

function checkBody(body: string) {
  if (hasLink(body)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Links aren’t allowed in comments. Take it out and try again." });
  }
  if (!checkContent(body)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Swearing is fine, but slurs, threats and harassment aren’t. Change it and try again." });
  }
}

export const commentRouter = router({
  /** An entry's comments. Pages run from the newest back, but each page reads oldest first. */
  list: publicProcedure.input(listCommentsSchema).query(async ({ input, ctx }) => {
    const viewerId = ctx.session?.user.id ?? null;
    const entry = await findEntry(ctx.db, input.entryId, viewerId);
    const offset = input.cursor ?? 0;

    const [rows, [total]] = await Promise.all([
      ctx.db.query.entryComments.findMany({
        where: eq(entryComments.entryId, entry.id),
        orderBy: [desc(entryComments.createdAt), desc(entryComments.id)],
        limit: input.limit,
        offset,
        columns: { id: true, body: true, createdAt: true, editedAt: true, userId: true },
        extras: {
          // comment_likes is named by hand: inside this query Drizzle points every column object at entry_comments.
          likeCount: sql<number>`(select count(*)::int from comment_likes cl where cl.comment_id = ${entryComments.id})`.as("like_count"),
          isLiked: sql<boolean>`exists (select 1 from comment_likes cl where cl.comment_id = ${entryComments.id} and cl.user_id = ${viewerId}::text)`.as("is_liked"),
        },
        with: { user: { columns: publicUserColumns } },
      }),
      ctx.db.select({ count: sql<number>`COUNT(*)::int` }).from(entryComments).where(eq(entryComments.entryId, entry.id)),
    ]);

    const count = total?.count ?? 0;
    return {
      items: rows.reverse().map(({ userId, ...c }) => ({
        ...c,
        isMine: userId === viewerId,
        // Your own comments, and anyone's on your entry.
        canDelete: viewerId !== null && (userId === viewerId || entry.userId === viewerId),
      })),
      count,
      nextCursor: offset + input.limit < count ? offset + input.limit : undefined,
    };
  }),

  create: protectedProcedure.input(createCommentSchema).mutation(async ({ input, ctx }) => {
    const entry = await findEntry(ctx.db, input.entryId, ctx.user.id);
    if (entry.status !== "published") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Publish this entry before commenting on it." });
    }
    checkBody(input.body);

    return ctx.db.transaction(async (tx) => {
      // One at a time per person, so a burst of requests can't slip past the limits together.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`comment:${ctx.user.id}`}))`);
      for (const { max, within, wait } of LIMITS) {
        const [recent] = await tx
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(entryComments)
          .where(and(eq(entryComments.userId, ctx.user.id), gt(entryComments.createdAt, new Date(Date.now() - within))));
        if ((recent?.count ?? 0) >= max) {
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `You’ve posted a lot of comments. ${wait}` });
        }
      }
      const [comment] = await tx
        .insert(entryComments)
        .values({ entryId: entry.id, userId: ctx.user.id, body: input.body, createdAt: new Date() })
        .returning({ id: entryComments.id });
      return comment!;
    });
  }),

  /** Only for whoever wrote it. The same rules apply as when posting. */
  edit: protectedProcedure.input(editCommentSchema).mutation(async ({ input, ctx }) => {
    const comment = await ctx.db.query.entryComments.findFirst({
      where: eq(entryComments.id, input.commentId),
      columns: { id: true, userId: true, body: true, entryId: true },
    });
    if (!comment) throw new TRPCError({ code: "NOT_FOUND", message: "That comment has been deleted." });
    if (comment.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
    const entry = await findEntry(ctx.db, comment.entryId, ctx.user.id);
    if (entry.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
    if (comment.body === input.body) return { ok: true };
    checkBody(input.body);
    await ctx.db.update(entryComments).set({ body: input.body, editedAt: new Date() }).where(eq(entryComments.id, comment.id));
    return { ok: true };
  }),

  /** Says whether you like it, rather than flipping it, so a double click can't undo itself. */
  like: protectedProcedure.input(likeCommentSchema).mutation(async ({ input, ctx }) => {
    const comment = await ctx.db.query.entryComments.findFirst({
      where: eq(entryComments.id, input.commentId),
      columns: { id: true, entryId: true },
    });
    if (!comment) throw new TRPCError({ code: "NOT_FOUND", message: "That comment has been deleted." });
    const entry = await findEntry(ctx.db, comment.entryId, ctx.user.id);
    if (entry.status !== "published") throw new TRPCError({ code: "NOT_FOUND" });
    if (input.liked) {
      await ctx.db.insert(commentLikes).values({ commentId: comment.id, userId: ctx.user.id }).onConflictDoNothing();
    } else {
      await ctx.db.delete(commentLikes).where(and(eq(commentLikes.commentId, comment.id), eq(commentLikes.userId, ctx.user.id)));
    }
    return { ok: true };
  }),

  /** For whoever wrote the comment, and whoever's entry it's on. */
  delete: protectedProcedure.input(deleteCommentSchema).mutation(async ({ input, ctx }) => {
    const comment = await ctx.db.query.entryComments.findFirst({
      where: eq(entryComments.id, input.commentId),
      columns: { id: true, userId: true },
      with: { entry: { columns: { userId: true } } },
    });
    if (!comment) return { ok: true }; // Already gone.
    if (comment.userId !== ctx.user.id && comment.entry.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
    await ctx.db.delete(entryComments).where(eq(entryComments.id, comment.id));
    return { ok: true };
  }),
});
