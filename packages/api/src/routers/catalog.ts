import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq, and, inArray, isNotNull, desc, gte, sql } from "drizzle-orm";
import { artists, albums, tracks, albumEntries } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { usesMusicBrainz } from "@groovelog/validators/discover";
import { router, publicProcedure } from "../trpc";
import { NO_RATINGS, getRatingDistribution, getRatingStats, getUserRatings } from "../lib/community";
import { savedAlbums, searchLocal } from "../lib/local-search";
import { getMusicClient } from "../lib/music-source";
import {
  getBestImage,
  normalizeAlbumType,
} from "../lib/spotify";
import type {
  SpotifyArtistSimple,
  SpotifyAlbumSimple,
  SpotifyTrackSimple,
} from "../lib/spotify";

// ─── Helpers ──────────────────────────────────────────────────────────────────

export async function upsertArtist(
  ctx: { db: DB },
  artist: SpotifyArtistSimple & { images?: Array<{ url: string }>; genres?: string[]; popularity?: number }
) {
  const [row] = await ctx.db
    .insert(artists)
    .values({
      spotifyId: artist.id,
      name: artist.name,
      imageUrl: artist.images ? (artist.images[0]?.url ?? null) : null,
      genres: artist.genres ?? [],
      popularity: artist.popularity ?? 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: artists.spotifyId,
      set: {
        name: artist.name,
        // Artists that arrive attached to an album or song have only a name; keep what we already know.
        ...(artist.images ? { imageUrl: artist.images[0]?.url ?? null } : {}),
        ...(artist.genres ? { genres: artist.genres } : {}),
        ...(artist.popularity !== undefined ? { popularity: artist.popularity } : {}),
        updatedAt: new Date(),
      },
    })
    .returning();
  if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return row;
}

export async function upsertAlbum(
  ctx: { db: DB },
  spotifyAlbum: SpotifyAlbumSimple,
  artistId: string
) {
  const coverUrl = getBestImage(spotifyAlbum.images);
  const [row] = await ctx.db
    .insert(albums)
    .values({
      spotifyId: spotifyAlbum.id,
      title: spotifyAlbum.name,
      artistId,
      releaseDate: spotifyAlbum.release_date,
      coverUrl,
      totalTracks: spotifyAlbum.total_tracks,
      albumType: normalizeAlbumType(spotifyAlbum.album_type),
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: albums.spotifyId,
      set: {
        title: spotifyAlbum.name,
        coverUrl,
        totalTracks: spotifyAlbum.total_tracks,
        updatedAt: new Date(),
      },
    })
    .returning();
  if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  console.log("[upsertAlbum] row.id:", row.id, "| row.spotifyId:", row.spotifyId, "| input spotifyAlbum.id:", spotifyAlbum.id);
  return row;
}

export async function upsertTrack(
  ctx: { db: DB },
  spotifyTrack: SpotifyTrackSimple,
  albumId: string,
  artistId: string
) {
  const [row] = await ctx.db
    .insert(tracks)
    .values({
      spotifyId: spotifyTrack.id,
      title: spotifyTrack.name,
      albumId,
      artistId,
      durationMs: spotifyTrack.duration_ms,
      trackNumber: spotifyTrack.track_number,
      discNumber: spotifyTrack.disc_number,
      previewUrl: spotifyTrack.preview_url,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: tracks.spotifyId,
      set: {
        title: spotifyTrack.name,
        durationMs: spotifyTrack.duration_ms,
        previewUrl: spotifyTrack.preview_url,
        updatedAt: new Date(),
      },
    })
    .returning();
  if (!row) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return row;
}

/** Adds members' ratings, and the viewer's own, to a list of catalog rows. */
async function withRatings<T>(
  ctx: { db: DB; session: { user: { id: string } } | null },
  type: "album" | "track",
  rows: T[],
  idOf: (row: T) => string
) {
  const ids = rows.map(idOf);
  const [stats, own] = await Promise.all([
    getRatingStats(ctx.db, type, ids),
    getUserRatings(ctx.db, ctx.session?.user.id, type, ids),
  ]);
  return rows.map((row) => ({
    ...row,
    ...(stats.get(idOf(row)) ?? NO_RATINGS),
    userRating: own.get(idOf(row)) ?? null,
  }));
}

type LocalResults = Awaited<ReturnType<typeof searchLocal>>;

/** MusicBrainz finds no songs or photos and doesn't know what's popular here, so what we already have goes first. */
function addLocal(results: LocalResults, local: LocalResults) {
  const have = new Set(local.albums.map((a) => a.album.spotifyId));
  results.albums = [...local.albums, ...results.albums.filter((a) => !have.has(a.album.spotifyId))].slice(0, 30);
  const known = new Set(local.artists.map((a) => a.spotifyId));
  results.artists = [...local.artists, ...results.artists.filter((a) => !known.has(a.spotifyId))].slice(0, 12);
  results.tracks = local.tracks;
}

/** Ratings for albums that may not be in our database yet. */
async function rateBySpotifyId<T extends { album: { spotifyId: string } }>(ctx: Parameters<typeof withRatings>[0], rows: T[]) {
  const saved = await savedAlbums(ctx.db, rows.map((r) => r.album.spotifyId));
  const rated = new Map((await withRatings(ctx, "album", saved, (a) => a.id)).map((r) => [r.spotifyId, r]));
  return rows.map((row) => {
    const r = rated.get(row.album.spotifyId);
    return { ...row, avgRating: r?.avgRating ?? null, ratingCount: r?.ratingCount ?? 0, userRating: r?.userRating ?? null };
  });
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const catalogRouter = router({
  /**
   * Albums, artists and songs for a query in one Spotify request, for results as you type.
   * Nothing is saved to the catalog: an album is stored when someone opens it.
   */
  searchAll: publicProcedure
    .input(z.object({ query: z.string().trim().min(1).max(200) }))
    .query(async ({ input, ctx }) => {
      const query = input.query.toLowerCase().replace(/\s+/g, " ");
      const found = await getMusicClient(ctx.redis)
        .search(query, "album,artist,track")
        .catch(() => null);

      // Full albums ahead of singles; otherwise Spotify's order, which is by relevance.
      const items = (found?.albums?.items ?? []).filter((a) => a.images.length > 0);
      const results = found
        ? {
            albums: [...items.filter((a) => a.album_type !== "single"), ...items.filter((a) => a.album_type === "single")].map((a) => ({
              album: { spotifyId: a.id, title: a.name, coverUrl: getBestImage(a.images), releaseDate: a.release_date as string | null },
              artist: { spotifyId: a.artists[0]?.id ?? "", name: a.artists[0]?.name ?? "" },
            })),
            // Artists without a photo are nearly always lookalike or empty profiles.
            artists: (found.artists?.items ?? [])
              .filter((a) => a.images?.length || usesMusicBrainz)
              .map((a) => ({ spotifyId: a.id, name: a.name, imageUrl: a.images?.[0]?.url ?? null })),
            tracks: (found.tracks?.items ?? []).map((t) => ({
              spotifyId: t.id,
              title: t.name,
              artist: t.artists[0]?.name ?? "",
              albumTitle: t.album?.name ?? "",
              coverUrl: t.album ? getBestImage(t.album.images) : null,
            })),
          }
        : await searchLocal(ctx.db, query);
      if (found && usesMusicBrainz) addLocal(results, await searchLocal(ctx.db, query));

      return { ...results, albums: await rateBySpotifyId(ctx, results.albums), limited: !found };
    }),

  /** Albums members have logged, most recent first. */
  getRecentlyLogged: publicProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        spotifyId: albums.spotifyId,
        title: albums.title,
        artist: artists.name,
        coverUrl: albums.coverUrl,
        releaseDate: albums.releaseDate,
      })
      .from(albumEntries)
      .innerJoin(albums, eq(albums.id, albumEntries.albumId))
      .innerJoin(artists, eq(artists.id, albums.artistId))
      .where(and(eq(albumEntries.status, "published"), isNotNull(albums.coverUrl)))
      .groupBy(albums.id, artists.name)
      .orderBy(desc(sql`MAX(${albumEntries.publishedAt})`))
      .limit(96);
    return rows.map(({ releaseDate, coverUrl, ...a }) => ({
      ...a,
      coverUrl: coverUrl as string,
      year: releaseDate?.slice(0, 4) ?? null,
    }));
  }),

  search: publicProcedure
    .input(
      z.object({
        query: z.string().min(1).max(200),
        type: z.enum(["album", "track", "artist"]),
        cursor: z.number().optional(), // offset
      })
    )
    .query(async ({ input, ctx }) => {
      const offset = input.cursor ?? 0;
      const spotify = getMusicClient(ctx.redis);
      const searchResult = await spotify.search(input.query, input.type, offset).catch(() => null);
      if (!searchResult) {
        // Everything we have comes back at once, so there's never a next page.
        const local = offset === 0 ? await searchLocal(ctx.db, input.query) : { albums: [], artists: [], tracks: [] };
        return {
          albums: input.type === "album" ? await rateBySpotifyId(ctx, local.albums) : [],
          artists: input.type === "artist" ? local.artists : [],
          tracks: input.type === "track" ? local.tracks : [],
          nextCursor: undefined,
          limited: true,
        };
      }

      const albumResults: Array<{
        album: typeof albums.$inferSelect;
        artist: typeof artists.$inferSelect;
      }> = [];

      const trackResults: Array<{
        track: typeof tracks.$inferSelect;
        album: typeof albums.$inferSelect;
        artist: typeof artists.$inferSelect;
      }> = [];

      const artistResults: Array<typeof artists.$inferSelect> = [];
      let total = 0;

      if (input.type === "album") {
        total = searchResult.albums?.total ?? 0;
        for (const spotifyAlbum of searchResult.albums?.items ?? []) {
          const primaryArtist = spotifyAlbum.artists[0];
          if (!primaryArtist) continue;
          const artist = await upsertArtist(ctx, primaryArtist);
          const album = await upsertAlbum(ctx, spotifyAlbum, artist.id);
          albumResults.push({ album, artist });
        }
      } else if (input.type === "track") {
        total = searchResult.tracks?.total ?? 0;
        for (const spotifyTrack of searchResult.tracks?.items ?? []) {
          const primaryArtist = spotifyTrack.artists[0];
          if (!primaryArtist || !spotifyTrack.album) continue;
          const artist = await upsertArtist(ctx, primaryArtist);
          const album = await upsertAlbum(ctx, spotifyTrack.album, artist.id);
          const track = await upsertTrack(ctx, spotifyTrack, album.id, artist.id);
          trackResults.push({ track, album, artist });
        }
      } else {
        total = searchResult.artists?.total ?? 0;
        for (const spotifyArtist of searchResult.artists?.items ?? []) {
          const artist = await upsertArtist(ctx, {
            ...spotifyArtist,
            images: spotifyArtist.images,
            genres: spotifyArtist.genres,
            popularity: spotifyArtist.popularity,
          });
          artistResults.push(artist);
        }
      }

      const nextOffset = offset + 10;
      return {
        albums: (await withRatings(ctx, "album", albumResults, (r) => r.album.id)).map(({ album, artist, ...ratings }) => ({
          album: { spotifyId: album.spotifyId, title: album.title, coverUrl: album.coverUrl, releaseDate: album.releaseDate },
          artist: { spotifyId: artist.spotifyId, name: artist.name },
          ...ratings,
        })),
        tracks: trackResults.map(({ track, album, artist }) => ({
          spotifyId: track.spotifyId,
          title: track.title,
          artist: artist.name,
          albumTitle: album.title,
          coverUrl: album.coverUrl,
        })),
        artists: artistResults.map((a) => ({ spotifyId: a.spotifyId, name: a.name, imageUrl: a.imageUrl })),
        nextCursor: nextOffset < total ? nextOffset : undefined,
        limited: false,
      };
    }),

  getAlbum: publicProcedure
    .input(z.object({ spotifyId: z.string().min(1) }))
    .query(async ({ input, ctx }) => {
      const spotify = getMusicClient(ctx.redis);
      const spotifyAlbum = await spotify.getAlbum(input.spotifyId);

      const primaryArtist = spotifyAlbum.artists[0];
      if (!primaryArtist) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Album has no artist" });
      }

      const artist = await upsertArtist(ctx, primaryArtist);

      const album = await upsertAlbum(ctx, spotifyAlbum, artist.id);

      // Upsert all tracks (Spotify sometimes returns null for unavailable tracks)
      const trackRows = [];
      const trackItems = (spotifyAlbum.tracks?.items ?? []).filter(
        (t): t is SpotifyTrackSimple => t !== null
      );
      for (const spotifyTrack of trackItems) {
        const trackArtist = spotifyTrack.artists[0] ?? primaryArtist;
        const track = await upsertTrack(
          ctx,
          spotifyTrack,
          album.id,
          trackArtist.id === primaryArtist.id ? artist.id : (await upsertArtist(ctx, trackArtist)).id
        );
        trackRows.push({ track });
      }

      const [rated, ratedTracks, distribution, [entries]] = await Promise.all([
        withRatings(ctx, "album", [{ album, artist }], (r) => r.album.id),
        withRatings(ctx, "track", trackRows, (r) => r.track.id),
        getRatingDistribution(ctx.db, "album", album.id),
        // Counted apart from ratings: a few old entries were published without one.
        ctx.db
          .select({ count: sql<number>`COUNT(*)::int` })
          .from(albumEntries)
          .where(and(eq(albumEntries.albumId, album.id), eq(albumEntries.status, "published"))),
      ]);

      return { ...rated[0]!, tracks: ratedTracks, distribution, entryCount: entries?.count ?? 0 };
    }),

  getTrack: publicProcedure
    .input(z.object({ spotifyId: z.string().min(1) }))
    .query(async ({ input, ctx }) => {
      const spotify = getMusicClient(ctx.redis);
      const spotifyTrack = await spotify.getTrack(input.spotifyId);

      const primaryArtist = spotifyTrack.artists[0];
      if (!primaryArtist) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Track has no artist" });
      }

      const artist = await upsertArtist(ctx, primaryArtist);
      if (!spotifyTrack.album) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Track has no album" });
      }
      const album = await upsertAlbum(ctx, spotifyTrack.album, artist.id);
      const track = await upsertTrack(ctx, spotifyTrack, album.id, artist.id);

      const [rated, distribution] = await Promise.all([
        withRatings(ctx, "track", [{ track, album, artist }], (r) => r.track.id),
        getRatingDistribution(ctx.db, "track", track.id),
      ]);

      return { ...rated[0]!, distribution };
    }),

  getArtist: publicProcedure
    .input(z.object({ spotifyId: z.string().min(1) }))
    .query(async ({ input, ctx }) => {
      const spotify = getMusicClient(ctx.redis);
      const spotifyArtist = await spotify.getArtist(input.spotifyId);
      const artist = await upsertArtist(ctx, spotifyArtist);
      return { artist, followerCount: spotifyArtist.followers?.total ?? null };
    }),

  getArtistAlbums: publicProcedure
    .input(
      z.object({
        spotifyId: z.string().min(1),
        /** Spotify files EPs under singles. */
        kind: z.enum(["album", "single"]).default("album"),
        limit: z.number().int().min(1).max(10).default(10),
        cursor: z.number().optional(), // offset into Spotify's results
      })
    )
    .query(async ({ input, ctx }) => {
      const offset = input.cursor ?? 0;
      const limit = input.limit;

      const spotify = getMusicClient(ctx.redis);
      const spotifyArtist = await spotify.getArtist(input.spotifyId);
      const artist = await upsertArtist(ctx, spotifyArtist);

      const { items: spotifyAlbums, total } = await spotify.getArtistAlbums(
        input.spotifyId,
        offset,
        limit,
        input.kind
      );

      const albumResults = [];
      for (const spotifyAlbum of spotifyAlbums) {
        const album = await upsertAlbum(ctx, spotifyAlbum, artist.id);
        albumResults.push({ album });
      }

      const nextOffset = offset + limit;
      return {
        albums: await withRatings(ctx, "album", albumResults, (r) => r.album.id),
        total,
        nextCursor: nextOffset < total ? nextOffset : undefined,
      };
    }),

  getTrending: publicProcedure.query(async ({ ctx }) => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const mostLogged = await ctx.db
      .select({ albumId: albumEntries.albumId })
      .from(albumEntries)
      .where(and(eq(albumEntries.status, "published"), gte(albumEntries.publishedAt, sevenDaysAgo)))
      .groupBy(albumEntries.albumId)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(10);

    const albumIds = mostLogged.map((r) => r.albumId);

    if (albumIds.length === 0) return { albums: [] };

    const trendingAlbums = await ctx.db.query.albums.findMany({
      where: inArray(albums.id, albumIds),
      with: { artist: true },
    });

    return { albums: trendingAlbums };
  }),
});
