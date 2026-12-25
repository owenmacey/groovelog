import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { albumEntries, commentLikes, commentReports, entryComments } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import {
  createCommentSchema,
  deleteCommentSchema,
  editCommentSchema,
  likeCommentSchema,
  listCommentsSchema,
  reportCommentSchema,
} from "@groovelog/validators";
import { postingProcedure, protectedProcedure, publicProcedure, router } from "../trpc";
import { lockThread, removeComment } from "../lib/comments";
import { checkContent, hasLink } from "../lib/moderation";
import { publicUserColumns } from "../lib/public-user";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** How many comments one person can post in a stretch of time. */
const LIMITS = [
  { max: 5, within: 10 * MINUTE, wait: "Try again in a few minutes." },
  { max: 50, within: DAY, wait: "Try again tomorrow." },
];
/** One report hides a comment, so one person can't be allowed to hide a whole conversation. */
const REPORTS_PER_DAY = 10;

/** Comments live on published entries. When an entry goes back to being a draft, only its owner still sees them. */
async function findEntry(db: DB, entryId: string, viewerId: string | null) {
  const entry = await db.query.albumEntries.findFirst({
    where: eq(albumEntries.id, entryId),
    columns: { id: true, userId: true, status: true },
  });
  if (!entry || (entry.status !== "published" && entry.userId !== viewerId)) throw new TRPCError({ code: "NOT_FOUND" });
  return entry;
}

const GONE = "That comment isn’t there any more.";

/** A comment someone wants to do something with. Hidden and deleted ones count as gone. */
async function findComment(db: DB, commentId: string, viewerId: string) {
  const comment = await db.query.entryComments.findFirst({ where: eq(entryComments.id, commentId) });
  if (!comment || comment.deletedAt || comment.hiddenAt) throw new TRPCError({ code: "NOT_FOUND", message: GONE });
  const entry = await findEntry(db, comment.entryId, viewerId);
  if (entry.status !== "published") throw new TRPCError({ code: "NOT_FOUND", message: GONE });
  return comment;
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
  /** An entry's comments, each with its replies. Pages run from the newest thread back, but each page reads oldest first. */
  list: publicProcedure.input(listCommentsSchema).query(async ({ input, ctx }) => {
    const viewerId = ctx.session?.user.id ?? null;
    const entry = await findEntry(ctx.db, input.entryId, viewerId);
    const offset = input.cursor ?? 0;

    // Reported comments are hidden from everyone but whoever wrote them, who is told why.
    const shown = sql`(${entryComments.deletedAt} is null and (${entryComments.hiddenAt} is null or ${entryComments.userId} = ${viewerId}::text))`;
    const hasShownReply = sql`exists (select 1 from entry_comments r where r.parent_id = ${entryComments.id} and r.deleted_at is null and (r.hidden_at is null or r.user_id = ${viewerId}::text))`;
    const fields = {
      columns: { id: true, body: true, createdAt: true, editedAt: true, hiddenAt: true, deletedAt: true, userId: true, parentId: true },
      extras: {
        // comment_likes is named by hand: inside this query Drizzle points every column object at entry_comments.
        likeCount: sql<number>`(select count(*)::int from comment_likes cl where cl.comment_id = ${entryComments.id})`.as("like_count"),
        isLiked: sql<boolean>`exists (select 1 from comment_likes cl where cl.comment_id = ${entryComments.id} and cl.user_id = ${viewerId}::text)`.as("is_liked"),
      },
      with: { user: { columns: publicUserColumns } },
    } as const;

    const [threads, [total]] = await Promise.all([
      ctx.db.query.entryComments.findMany({
        ...fields,
        where: and(eq(entryComments.entryId, entry.id), isNull(entryComments.parentId), sql`(${shown} or ${hasShownReply})`),
        orderBy: [desc(entryComments.createdAt), desc(entryComments.id)],
        limit: input.limit + 1,
        offset,
      }),
      ctx.db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(entryComments)
        .where(and(eq(entryComments.entryId, entry.id), isNull(entryComments.hiddenAt), isNull(entryComments.deletedAt))),
    ]);
    const page = threads.slice(0, input.limit).reverse();
    const replies = page.length
      ? await ctx.db.query.entryComments.findMany({
          ...fields,
          where: and(inArray(entryComments.parentId, page.map((c) => c.id)), shown),
          orderBy: [asc(entryComments.createdAt), asc(entryComments.id)],
        })
      : [];

    const present = ({ userId, hiddenAt, deletedAt, parentId, ...c }: (typeof threads)[number]) => {
      const isMine = userId === viewerId;
      if (deletedAt || (hiddenAt && !isMine)) {
        // Only its place in the thread is sent, never the words or who wrote them.
        return { id: c.id, state: deletedAt ? ("deleted" as const) : ("hidden" as const) };
      }
      return {
        ...c,
        state: "shown" as const,
        /** Reported, and only you can still see it. */
        underReview: hiddenAt !== null,
        isMine,
        // Your own comments, and anyone's on your entry.
        canDelete: viewerId !== null && (isMine || entry.userId === viewerId),
      };
    };
    return {
      items: page.map((c) => ({ ...present(c), replies: replies.filter((r) => r.parentId === c.id).map(present) })),
      count: total?.count ?? 0,
      nextCursor: threads.length > input.limit ? offset + input.limit : undefined,
    };
  }),

  create: postingProcedure.input(createCommentSchema).mutation(async ({ input, ctx }) => {
    const entry = await findEntry(ctx.db, input.entryId, ctx.user.id);
    if (entry.status !== "published") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Publish this entry before commenting on it." });
    }
    const target = input.replyTo ? await findComment(ctx.db, input.replyTo, ctx.user.id) : null;
    if (target && target.entryId !== entry.id) throw new TRPCError({ code: "NOT_FOUND", message: GONE });
    // Answering a reply joins the same thread.
    const parentId = target ? (target.parentId ?? target.id) : null;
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
      if (parentId && !(await lockThread(tx, parentId))) throw new TRPCError({ code: "NOT_FOUND", message: GONE });
      const [comment] = await tx
        .insert(entryComments)
        .values({ entryId: entry.id, userId: ctx.user.id, parentId, replyToUserId: target?.userId ?? null, body: input.body, createdAt: new Date() })
        .returning({ id: entryComments.id });
      return comment!;
    });
  }),

  /** Only for whoever wrote it. The same rules apply as when posting. */
  edit: postingProcedure.input(editCommentSchema).mutation(async ({ input, ctx }) => {
    const comment = await findComment(ctx.db, input.commentId, ctx.user.id);
    if (comment.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
    if (comment.body === input.body) return { ok: true };
    checkBody(input.body);
    // New words haven't been checked by the owner, so they can be reported again.
    // If a report landed in the meantime, the reported words stay as they were.
    const saved = await ctx.db
      .update(entryComments)
      .set({ body: input.body, editedAt: new Date(), keptAt: null })
      .where(and(eq(entryComments.id, comment.id), isNull(entryComments.hiddenAt), isNull(entryComments.deletedAt)))
      .returning({ id: entryComments.id });
    if (saved.length === 0) throw new TRPCError({ code: "NOT_FOUND", message: GONE });
    return { ok: true };
  }),

  /** Says whether you like it, rather than flipping it, so a double click can't undo itself. */
  like: postingProcedure.input(likeCommentSchema).mutation(async ({ input, ctx }) => {
    const comment = await findComment(ctx.db, input.commentId, ctx.user.id);
    if (input.liked) {
      await ctx.db.insert(commentLikes).values({ commentId: comment.id, userId: ctx.user.id }).onConflictDoNothing();
    } else {
      await ctx.db.delete(commentLikes).where(and(eq(commentLikes.commentId, comment.id), eq(commentLikes.userId, ctx.user.id)));
    }
    return { ok: true };
  }),

  /** Hides a comment until the owner has looked at it, unless they already have and kept it. */
  report: postingProcedure.input(reportCommentSchema).mutation(async ({ input, ctx }) => {
    const comment = await findComment(ctx.db, input.commentId, ctx.user.id);
    if (comment.userId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "You can delete your own comment instead." });
    return ctx.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`report:${ctx.user.id}`}))`);
      const [recent] = await tx
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(commentReports)
        .where(and(eq(commentReports.reporterId, ctx.user.id), gt(commentReports.createdAt, new Date(Date.now() - DAY))));
      if ((recent?.count ?? 0) >= REPORTS_PER_DAY) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "You’ve reported a lot of comments today. Try again tomorrow." });
      }
      const hidden = await tx
        .update(entryComments)
        .set({ hiddenAt: new Date() })
        .where(and(eq(entryComments.id, comment.id), isNull(entryComments.keptAt), isNull(entryComments.hiddenAt), isNull(entryComments.deletedAt)))
        .returning({ id: entryComments.id });
      if (hidden.length === 0) return { hidden: false };
      await tx
        .insert(commentReports)
        .values({ commentId: comment.id, reporterId: ctx.user.id, createdAt: new Date() })
        .onConflictDoUpdate({ target: [commentReports.commentId, commentReports.reporterId], set: { createdAt: new Date() } });
      return { hidden: true };
    });
  }),

  /** For whoever wrote the comment, and whoever's entry it's on. Still allowed when banned. */
  delete: protectedProcedure.input(deleteCommentSchema).mutation(async ({ input, ctx }) => {
    await ctx.db.transaction(async (tx) => {
      const comment = await tx.query.entryComments.findFirst({
        where: eq(entryComments.id, input.commentId),
        columns: { id: true, userId: true, parentId: true, hiddenAt: true, deletedAt: true },
        with: { entry: { columns: { userId: true } } },
      });
      if (!comment || comment.deletedAt) return; // Already gone.
      if (comment.userId !== ctx.user.id && comment.entry.userId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
      // Deleting a reported comment takes it off the site but not out of the owner's list, or it would be a way to dodge a ban.
      // The check is part of the update, in case a report lands at the same moment.
      const reported = await tx
        .update(entryComments)
        .set({ deletedAt: new Date() })
        .where(and(eq(entryComments.id, comment.id), sql`${entryComments.hiddenAt} is not null`))
        .returning({ id: entryComments.id });
      if (reported.length === 0) await removeComment(tx, comment);
    });
    return { ok: true };
  }),
});
