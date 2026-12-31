import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { commentReports, entryComments, userReports, users } from "@groovelog/db";
import { adminDeleteAccountSchema, resolveReportSchema, resolveUserReportSchema, unbanSchema } from "@groovelog/validators";
import { adminProcedure, router } from "../trpc";
import { removeComment } from "../lib/comments";
import { deleteAccount } from "../lib/delete-account";
import { publicUserColumns } from "../lib/public-user";
import { usernameIs } from "../lib/username";

/** Everything behind /reports. The owner's account only. */
export const moderationRouter = router({
  /** Reported accounts and comments waiting for a decision, longest wait first, and everyone who's banned. */
  overview: adminProcedure.query(async ({ ctx }) => {
    const [accountReports, reported, banned] = await Promise.all([
      ctx.db.query.userReports.findMany({
        where: isNull(userReports.checkedAt),
        orderBy: [asc(userReports.createdAt)],
        columns: { reason: true, note: true, createdAt: true },
        with: {
          user: { columns: { ...publicUserColumns, bannedAt: true, isAdmin: true } },
          reporter: { columns: publicUserColumns },
        },
      }),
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
    const accounts = new Map<string, { user: (typeof accountReports)[number]["user"]; reports: Omit<(typeof accountReports)[number], "user">[] }>();
    for (const { user, ...report } of accountReports) {
      const account = accounts.get(user.id);
      if (account) account.reports.push(report);
      else accounts.set(user.id, { user, reports: [report] });
    }
    return { accounts: Array.from(accounts.values()), reported, banned };
  }),

  /** How many accounts and comments are waiting, for the menu. */
  count: adminProcedure.query(async ({ ctx }) => {
    const [[comments], [accounts]] = await Promise.all([
      ctx.db.select({ count: sql<number>`COUNT(*)::int` }).from(entryComments).where(isNotNull(entryComments.hiddenAt)),
      ctx.db.select({ count: sql<number>`COUNT(DISTINCT ${userReports.userId})::int` }).from(userReports).where(isNull(userReports.checkedAt)),
    ]);
    return (comments?.count ?? 0) + (accounts?.count ?? 0);
  }),

  /** Clears the reports about an account, with or without banning it. */
  resolveAccount: adminProcedure.input(resolveUserReportSchema).mutation(async ({ input, ctx }) => {
    await ctx.db.transaction(async (tx) => {
      const waiting = and(eq(userReports.userId, input.userId), isNull(userReports.checkedAt), lte(userReports.createdAt, input.seenUpTo));
      const cleared = await tx.update(userReports).set({ checkedAt: new Date() }).where(waiting).returning({ userId: userReports.userId });
      if (cleared.length === 0) throw new TRPCError({ code: "NOT_FOUND", message: "That report has already been dealt with." });
      if (input.action !== "ban") return;
      const banned = await tx
        .update(users)
        .set({ bannedAt: new Date() })
        .where(and(eq(users.id, input.userId), eq(users.isAdmin, false)))
        .returning({ id: users.id });
      if (banned.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "You can’t ban your own account." });
    });
    return { ok: true };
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

  /** Deletes someone else's account and everything on it, the same way as deleting your own in Settings. */
  deleteAccount: adminProcedure.input(adminDeleteAccountSchema).mutation(async ({ input, ctx }) => {
    const target = await ctx.db.query.users.findFirst({
      where: and(eq(users.id, input.userId), usernameIs(input.username)),
      columns: { id: true, isAdmin: true },
    });
    if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "That account has gone or changed its username. Refresh the page and check." });
    if (target.isAdmin) throw new TRPCError({ code: "BAD_REQUEST", message: "This account looks after Reports, so it can’t be deleted here." });
    await deleteAccount(ctx.db, target.id);
    return { ok: true };
  }),
});
