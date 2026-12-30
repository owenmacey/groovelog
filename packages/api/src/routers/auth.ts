import { TRPCError } from "@trpc/server";
import bcrypt from "bcryptjs";
import type { Redis } from "ioredis";
import { eq, and, sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import { users, accounts, follows } from "@groovelog/db";
import { registerSchema, loginSchema, changeEmailSchema, confirmEmailSchema, deleteAccountSchema, requestPasswordResetSchema, resetPasswordSchema } from "@groovelog/validators";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import { getAuth } from "../lib/auth";
import { checkContent } from "../lib/moderation";
import { changeEmail, confirmEmail, hasLiveLink, sendConfirmLink } from "../lib/confirm-email";
import { deleteAccount } from "../lib/delete-account";
import { resetPassword, sendResetLink } from "../lib/password-reset";
import { tooManyTries } from "../lib/tries";
import { verifyTurnstile } from "../lib/turnstile";

/** Each account can cause this many confirmation emails a day. All of Groovelog shares 100 a day on Resend's free plan. */
const tooManyConfirmEmails = (redis: Redis, userId: string) => tooManyTries(redis, `confirm-email:${userId}`, 5, 24 * 60 * 60);
const TOO_MANY_CONFIRM = { code: "TOO_MANY_REQUESTS", message: "That’s a lot of emails for one day. Check your spam folder, or try again tomorrow." } as const;

export const authRouter = router({
  // Register creates the user + credential account manually so we can store username.
  // After registration the client must call auth.login to get a session cookie.
  register: publicProcedure
    .input(registerSchema)
    .mutation(async ({ input, ctx }) => {
      // Bot check first, before any database work. Tokens are single use; the form gets a new one on failure.
      const ip = ctx.req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
      const human = await verifyTurnstile(input.turnstileToken, ip);
      if (!human.ok) {
        throw new TRPCError(
          human.reason === "failed"
            ? { code: "BAD_REQUEST", message: "The robot check didn’t go through. Tick it again and retry." }
            : { code: "SERVICE_UNAVAILABLE", message: "Sign-up isn’t available right now. Try again in a few minutes." }
        );
      }

      // Username content check
      if (!checkContent(input.username, "name")) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Username contains inappropriate content",
        });
      }

      // Display name content check (only when explicitly provided)
      if (input.displayName && !checkContent(input.displayName, "name")) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Display name contains inappropriate content",
        });
      }

      // Username uniqueness check
      const existingUsername = await ctx.db.query.users.findFirst({
        where: eq(users.username, input.username),
      });
      if (existingUsername) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Username is already taken",
        });
      }

      // Email uniqueness check
      const existingEmail = await ctx.db.query.users.findFirst({
        where: eq(users.email, input.email),
      });
      if (existingEmail) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "An account with that email already exists",
        });
      }

      const passwordHash = await bcrypt.hash(input.password, 12);
      const userId = createId();
      const displayName = input.displayName ?? input.username;

      const [countRow] = await ctx.db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(users);
      const isDayOne = (countRow?.count ?? 0) < 100;

      await ctx.db.insert(users).values({
        id: userId,
        name: displayName,
        email: input.email,
        emailVerified: false,
        username: input.username,
        displayName,
        isDayOne,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await ctx.db.insert(accounts).values({
        id: createId(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      // Joined through someone's invite link: follow each other, so both feeds start with a friend in them.
      if (input.invitedBy) {
        try {
          const inviter = await ctx.db.query.users.findFirst({
            where: eq(users.username, input.invitedBy),
            columns: { id: true },
          });
          if (inviter && inviter.id !== userId) {
            await ctx.db
              .insert(follows)
              .values([
                { followerId: userId, followingId: inviter.id, createdAt: new Date() },
                { followerId: inviter.id, followingId: userId, createdAt: new Date() },
              ])
              .onConflictDoNothing();
          }
        } catch (err) {
          // The account is made either way; a missing follow isn't worth failing sign-up over.
          console.error("[auth.register] invite follow failed:", err);
        }
      }

      // Sign-up never fails because of this, and never waits long: the feed offers to send it again.
      const sending = sendConfirmLink(ctx.db, { id: userId, email: input.email }).catch((err) => {
        console.error("[auth.register] confirmation email not sent:", err instanceof Error ? err.message : err);
      });
      await Promise.race([sending, new Promise((resolve) => setTimeout(resolve, 3000))]);

      return { success: true };
    }),

  // Login delegates to Better Auth which verifies the password and sets a session cookie.
  login: publicProcedure
    .input(loginSchema)
    .mutation(async ({ input, ctx }) => {
      let response: Response;
      try {
        response = await getAuth().api.signInEmail({
          body: { email: input.email, password: input.password },
          asResponse: true,
        });
      } catch (err) {
        console.error("[login] getAuth().api.signInEmail threw:", err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Auth service error",
          cause: err,
        });
      }

      if (!response.ok) {
        const body = await response.text().catch(() => "(unreadable body)");
        console.error(
          `[login] signInEmail returned ${response.status}:`,
          body
        );
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Invalid email or password",
        });
      }

      // Forward all session cookies — getSetCookie() preserves each header separately
      for (const cookie of response.headers.getSetCookie()) {
        ctx.resHeaders.append("set-cookie", cookie);
      }

      const data = (await response.json()) as { user: unknown };
      return { success: true, user: data.user };
    }),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    const response = await getAuth().api.signOut({
      headers: ctx.req.headers,
      asResponse: true,
    });

    for (const cookie of response.headers.getSetCookie()) {
      ctx.resHeaders.append("set-cookie", cookie);
    }

    return { success: true };
  }),

  loginWithSpotify: publicProcedure.mutation(async ({ ctx }) => {
    const baseUrl =
      process.env["BETTER_AUTH_URL"] ?? "http://localhost:3000";
    // Better Auth's Spotify OAuth entry point — client navigates to this URL
    const callbackURL = `${process.env["NEXT_PUBLIC_APP_URL"] ?? baseUrl}/feed`;
    return {
      url: `${baseUrl}/api/auth/sign-in/spotify?callbackURL=${encodeURIComponent(callbackURL)}`,
    };
  }),

  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.session?.user) return null;

    // Fetch full user record with our custom fields
    const user = await ctx.db.query.users.findFirst({
      where: eq(users.id, ctx.session.user.id),
    });

    return user ?? null;
  }),

  /** Emails a reset link. The answer is the same whether or not the address has an account. */
  requestPasswordReset: publicProcedure.input(requestPasswordResetSchema).mutation(async ({ input, ctx }) => {
    const ip = ctx.req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const HOUR = 60 * 60;
    if (await tooManyTries(ctx.redis, `reset-ip:${ip}`, 20, HOUR)) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many tries. Wait an hour, then try again." });
    }
    if (await tooManyTries(ctx.redis, `reset-email:${input.email}`, 3, HOUR)) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "You’ve asked for a few of these already. Check your spam folder, or try again in an hour." });
    }
    try {
      await sendResetLink(ctx.db, input.email);
    } catch (err) {
      console.error("[auth.requestPasswordReset] not sent:", err instanceof Error ? err.message : err);
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "That email didn’t send. Try again in a few minutes." });
    }
    return { ok: true };
  }),

  resetPassword: publicProcedure.input(resetPasswordSchema).mutation(async ({ input, ctx }) => {
    if (!(await resetPassword(ctx.db, input.token, input.password))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This link has expired or already been used." });
    }
    return { ok: true };
  }),

  /** What the note in the feed needs. `sent`: a link that still works is out there. */
  emailStatus: protectedProcedure.query(async ({ ctx }) => {
    const user = await ctx.db.query.users.findFirst({ where: eq(users.id, ctx.user.id), columns: { email: true, emailVerified: true } });
    if (!user) throw new TRPCError({ code: "NOT_FOUND" });
    return { email: user.email, confirmed: user.emailVerified, sent: !user.emailVerified && (await hasLiveLink(ctx.db, ctx.user.id, user.email)) };
  }),

  sendConfirmation: protectedProcedure.mutation(async ({ ctx }) => {
    const user = await ctx.db.query.users.findFirst({ where: eq(users.id, ctx.user.id), columns: { id: true, email: true, emailVerified: true } });
    if (!user) throw new TRPCError({ code: "NOT_FOUND" });
    if (user.emailVerified) return { ok: true };
    if (await tooManyConfirmEmails(ctx.redis, user.id)) throw new TRPCError(TOO_MANY_CONFIRM);
    try {
      await sendConfirmLink(ctx.db, user);
    } catch (err) {
      console.error("[auth.sendConfirmation] not sent:", err instanceof Error ? err.message : err);
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "That email didn’t send. Try again in a few minutes." });
    }
    return { ok: true };
  }),

  /** Open to anyone with the link: it's often opened on a device that isn't logged in. */
  confirmEmail: publicProcedure.input(confirmEmailSchema).mutation(async ({ input, ctx }) => {
    if (!(await confirmEmail(ctx.db, input.token))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This link has expired or already been used." });
    }
    return { ok: true };
  }),

  /** For fixing a mistyped address. Only until it's confirmed: after that it's what proves the account is theirs. */
  changeEmail: protectedProcedure.input(changeEmailSchema).mutation(async ({ input, ctx }) => {
    const account = await ctx.db.query.accounts.findFirst({
      where: and(eq(accounts.userId, ctx.user.id), eq(accounts.providerId, "credential")),
      columns: { password: true },
    });
    if (!account?.password) throw new TRPCError({ code: "BAD_REQUEST", message: "This account has no password, so its address can’t be changed here." });
    if (await tooManyTries(ctx.redis, `change-email:${ctx.user.id}`, 5, 15 * 60)) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many tries. Wait 15 minutes, then try again." });
    }
    if (!(await bcrypt.compare(input.password, account.password))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "That’s not your password." });
    }
    if (await tooManyConfirmEmails(ctx.redis, ctx.user.id)) throw new TRPCError(TOO_MANY_CONFIRM);

    const result = await changeEmail(ctx.db, ctx.user.id, input.email);
    if (result === "taken") throw new TRPCError({ code: "CONFLICT", message: "Another account already uses that email." });
    if (result === "confirmed") throw new TRPCError({ code: "BAD_REQUEST", message: "Your email is already confirmed." });
    try {
      await sendConfirmLink(ctx.db, { id: ctx.user.id, email: input.email });
      return { sent: true };
    } catch (err) {
      console.error("[auth.changeEmail] not sent:", err instanceof Error ? err.message : err);
      return { sent: false };
    }
  }),

  /** Deletes the account for good. Open to banned members too: leaving is always allowed. */
  deleteAccount: protectedProcedure.input(deleteAccountSchema).mutation(async ({ input, ctx }) => {
    const [user, account] = await Promise.all([
      ctx.db.query.users.findFirst({ where: eq(users.id, ctx.user.id), columns: { isAdmin: true } }),
      ctx.db.query.accounts.findFirst({
        where: and(eq(accounts.userId, ctx.user.id), eq(accounts.providerId, "credential")),
        columns: { password: true },
      }),
    ]);
    if (!user) throw new TRPCError({ code: "NOT_FOUND" });
    if (user.isAdmin) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This account looks after Reports, so it can’t be deleted here." });
    }
    if (!account?.password) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This account has no password. Write to the address in our Privacy Policy and we’ll delete it." });
    }
    if (await tooManyTries(ctx.redis, `delete-account:${ctx.user.id}`, 5, 15 * 60)) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many tries. Wait 15 minutes, then try again." });
    }
    // Not UNAUTHORIZED: they are logged in, it's only the password that's wrong.
    if (!(await bcrypt.compare(input.password, account.password))) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "That’s not your password." });
    }

    await deleteAccount(ctx.db, ctx.user.id);

    try {
      const response = await getAuth().api.signOut({ headers: ctx.req.headers, asResponse: true });
      for (const cookie of response.headers.getSetCookie()) ctx.resHeaders.append("set-cookie", cookie);
    } catch (err) {
      // The session went with the account; this only tidies the browser's cookie.
      console.error("[auth.deleteAccount] cookie not cleared:", err);
    }
    return { deleted: true };
  }),
});
