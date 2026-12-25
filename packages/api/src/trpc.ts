import { initTRPC, TRPCError } from "@trpc/server";
import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import superjson from "superjson";
import { ZodError } from "zod";
import { eq } from "drizzle-orm";
import { getDb, users } from "@groovelog/db";
import { getRedis } from "./lib/redis";
import { getAuth } from "./lib/auth";

// ─── Context ──────────────────────────────────────────────────────────────────

export async function createContext({
  req,
  resHeaders,
}: FetchCreateContextFnOptions) {
  const session = await getAuth().api.getSession({ headers: req.headers });

  return {
    db: getDb(),
    redis: getRedis(),
    session,
    req,
    resHeaders,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;

// ─── tRPC init ────────────────────────────────────────────────────────────────

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError
            ? error.cause.flatten()
            : null,
      },
    };
  },
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

// ─── Middleware ───────────────────────────────────────────────────────────────

const isAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: {
      ...ctx,
      session: ctx.session,
      user: ctx.session.user,
    },
  });
});

// ─── Procedures ───────────────────────────────────────────────────────────────

export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(isAuthed);

export const BANNED_MESSAGE = "Your account is blocked from posting. If you think that’s a mistake, write to the address in our Terms of Service.";

/** For anything other people can see. Logged in, and not banned. Read fresh each time, so a ban works straight away. */
export const postingProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const user = await ctx.db.query.users.findFirst({ where: eq(users.id, ctx.user.id), columns: { bannedAt: true } });
  if (!user || user.bannedAt) throw new TRPCError({ code: "FORBIDDEN", message: BANNED_MESSAGE });
  return next();
});

/** The owner's account only. Everyone else is told there's nothing here. */
export const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const user = await ctx.db.query.users.findFirst({ where: eq(users.id, ctx.user.id), columns: { isAdmin: true } });
  if (!user?.isAdmin) throw new TRPCError({ code: "NOT_FOUND" });
  return next();
});
