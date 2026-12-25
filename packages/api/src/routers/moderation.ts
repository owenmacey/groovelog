import { TRPCError } from "@trpc/server";
import { asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { commentReports, entryComments, users } from "@groovelog/db";
import { resolveReportSchema, unbanSchema } from "@groovelog/validators";
import { adminProcedure, router } from "../trpc";
import { removeComment } from "../lib/comments";
import { publicUserColumns } from "../lib/public-user";

/** Everything behind /reports. The owner's account only. */
export const moderationRouter = router({
  /** Reported comments waiting for a decision, longest wait first, and everyone who's banned. */
  overview: adminProcedure.query(async ({ ctx }) => {
    const [reported, banned] = await Promise.all([
      ctx.db.query.entryComments.findMany({
        where: isNotNull(entryComments.hiddenAt),
        orderBy: [asc(entryComments.hiddenAt)],
        columns: { id: true, body: true, createdAt: true, hiddenAt: true, deletedAt: true },
        with: {
          user: { columns: { ...publicUserColumns, bannedAt: true, isAdmin: true } },
          entry: {
            columns: { id: true },
            with: { user: { columns: publicUserColumns }, album: { columns: { title: true } } },
          },
          reports: { columns: { createdAt: true }, with: { reporter: { columns: publicUserColumns } }, orderBy: [asc(commentReports.createdAt)] },
        },
      }),
      ctx.db.query.users.findMany({
        where: isNotNull(users.bannedAt),
        orderBy: [desc(users.bannedAt)],
        columns: { ...publicUserColumns, bannedAt: true },
      }),
    ]);
    return { reported, banned };
  }),

  /** How many comments are waiting, for the menu. */
  count: adminProcedure.query(async ({ ctx }) => {
    const [row] = await ctx.db.select({ count: sql<number>`COUNT(*)::int` }).from(entryComments).where(isNotNull(entryComments.hiddenAt));
    return row?.count ?? 0;
  }),

  resolve: adminProcedure.input(resolveReportSchema).mutation(async ({ input, ctx }) => {
    await ctx.db.transaction(async (tx) => {
      const comment = await tx.query.entryComments.findFirst({
        where: eq(entryComments.id, input.commentId),
        columns: { id: true, parentId: true, hiddenAt: true, deletedAt: true },
        with: { user: { columns: { id: true, isAdmin: true } } },
      });
      if (!comment?.hiddenAt) throw new TRPCError({ code: "NOT_FOUND", message: "That report has already been dealt with." });

      if (input.action === "keep") {
        if (comment.deletedAt) throw new TRPCError({ code: "BAD_REQUEST", message: "That comment has already been deleted." });
        await tx.update(entryComments).set({ hiddenAt: null, keptAt: new Date() }).where(eq(entryComments.id, comment.id));
        return;
      }
      if (input.action === "ban") {
        if (comment.user.isAdmin) throw new TRPCError({ code: "BAD_REQUEST", message: "You can’t ban your own account." });
        await tx.update(users).set({ bannedAt: new Date() }).where(eq(users.id, comment.user.id));
      }
      await removeComment(tx, comment);
    });
    return { ok: true };
  }),

  unban: adminProcedure.input(unbanSchema).mutation(async ({ input, ctx }) => {
    await ctx.db.update(users).set({ bannedAt: null }).where(eq(users.id, input.userId));
    return { ok: true };
  }),
});
