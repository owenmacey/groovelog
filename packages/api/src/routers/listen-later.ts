import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { albumEntries, albums, artists, listenLater } from "@groovelog/db";
import { LISTEN_LATER_MAX, setListenLaterSchema } from "@groovelog/validators";
import { protectedProcedure, router } from "../trpc";
import { ensureAlbum } from "../lib/ensure-album";

/**
 * Albums a member wants to hear. Private: everything here is about the person asking, and nothing
 * else on the site may show or count these. Publishing an entry takes its album off (`entry.publish`).
 */
export const listenLaterRouter = router({
  /** Newest first. */
  list: protectedProcedure.query(({ ctx }) =>
    ctx.db
      .select({
        spotifyId: albums.spotifyId,
        title: albums.title,
        artist: artists.name,
        coverUrl: albums.coverUrl,
        releaseDate: albums.releaseDate,
      })
      .from(listenLater)
      .innerJoin(albums, eq(albums.id, listenLater.albumId))
      .innerJoin(artists, eq(artists.id, albums.artistId))
      .where(eq(listenLater.userId, ctx.user.id))
      .orderBy(desc(listenLater.createdAt))
  ),

  /** Just the Spotify ids, to mark albums that are already saved. */
  ids: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({ spotifyId: albums.spotifyId })
      .from(listenLater)
      .innerJoin(albums, eq(albums.id, listenLater.albumId))
      .where(eq(listenLater.userId, ctx.user.id));
    return rows.map((r) => r.spotifyId);
  }),

  set: protectedProcedure.input(setListenLaterSchema).mutation(async ({ input, ctx }) => {
    if (!input.saved) {
      const album = ctx.db.select({ id: albums.id }).from(albums).where(eq(albums.spotifyId, input.albumSpotifyId));
      await ctx.db.delete(listenLater).where(and(eq(listenLater.userId, ctx.user.id), eq(listenLater.albumId, album)));
      return { saved: false };
    }

    const [mine] = await ctx.db.select({ count: sql<number>`COUNT(*)::int` }).from(listenLater).where(eq(listenLater.userId, ctx.user.id));
    if ((mine?.count ?? 0) >= LISTEN_LATER_MAX) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `Your list is full at ${LISTEN_LATER_MAX} albums. Take some off first.` });
    }
    const albumId = await ensureAlbum(ctx, input.albumSpotifyId);
    const logged = await ctx.db.query.albumEntries.findFirst({
      where: and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.albumId, albumId), eq(albumEntries.status, "published")),
      columns: { id: true },
    });
    if (logged) throw new TRPCError({ code: "BAD_REQUEST", message: "That album is already in your log." });
    await ctx.db.insert(listenLater).values({ userId: ctx.user.id, albumId }).onConflictDoNothing();
    return { saved: true };
  }),
});
