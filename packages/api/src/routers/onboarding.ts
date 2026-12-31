import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { albumEntries, albums, artists, userMusicPreferences } from "@groovelog/db";
import { ONBOARDING_GENRES, savePreferencesInputSchema } from "@groovelog/validators";
import { GENRES, WELL_KNOWN_ARTISTS, discoverAlbums, discoverByArtist, usesMusicBrainz, type WallAlbum } from "@groovelog/validators/discover";
import { protectedProcedure, router, type Context } from "../trpc";
import { getMusicClient } from "../lib/music-source";
import type { SpotifyAlbumSimple } from "../lib/spotify";

// ─── Types ────────────────────────────────────────────────────────────────────

export type { WallAlbum };

const WALL_MAX = 60;
const ARTIST_CACHE_TTL = 60 * 60 * 24 * 30;
/** Spotify locks the whole site out of search for hours after a burst, so one wall can only ask it about this many artists. */
const MAX_LOOKUPS = 10;
const MY_WALL_ARTISTS = 14;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Lowercase, drop "(Deluxe Edition)"-style suffixes and punctuation, for matching. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s*[([][^)\]]*(deluxe|edition|remaster|anniversary|version|expanded|bonus)[^)\]]*[)\]]/g, "")
    .replace(/\s+-\s+.*(remaster|edition|version).*$/g, "")
    .replace(/[^a-z0-9\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]+/g, " ")
    .trim();
}

function cleanTitle(title: string): string {
  return title.replace(/\s*[([][^)\]]*(deluxe|edition|remaster|anniversary|version|expanded)[^)\]]*[)\]]/gi, "").trim();
}

/** A cover around 300px wide: sharp on the wall without pulling the 640px original. */
function wallImage(images: SpotifyAlbumSimple["images"]): string | null {
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((im) => (im.width ?? 0) >= 300) ?? sorted[sorted.length - 1])?.url ?? null;
}

function toWallAlbum(a: SpotifyAlbumSimple): WallAlbum | null {
  const coverUrl = wallImage(a.images);
  if (!coverUrl) return null;
  return {
    spotifyId: a.id,
    title: cleanTitle(a.name),
    artist: a.artists[0]?.name ?? "",
    coverUrl,
    year: a.release_date ? a.release_date.slice(0, 4) : null,
  };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Live records, remixes, compilations and split-disc releases: not what someone means by "an album I've heard". */
const NOT_A_STUDIO_ALBUM =
  /(\(|\[|-\s*)live\b|\blive$|\blive\s+(at|in|from|on)\b|\b(rmx|remix(es|ed)?)\b|\b(greatest hits|best of|anthology|b-sides|collection|demos)\b|\bdis[ck]\s*\d/i;

const REISSUE = /\b(deluxe|edition|remaster(ed)?|anniversary|expanded|super)\b/i;

/**
 * An artist's studio albums, best known first. Spotify's search is ranked by popularity (its
 * artist-albums endpoint is newest-first and top-tracks is closed to this app). One search per
 * artist, remembered for a month and shared by everyone; when Spotify can't be asked, the
 * hand-picked list fills in.
 */
async function artistAlbums(ctx: WallContext, artist: { id: string; name: string }, lookups: { left: number }): Promise<WallAlbum[]> {
  const cacheKey = `artist:albums:v1:${usesMusicBrainz ? "musicbrainz:" : ""}${artist.id}`;
  const cached = await cacheGet(ctx.redis, cacheKey);
  if (cached) return JSON.parse(cached) as WallAlbum[];

  const fallback = discoverByArtist(artist.name);
  if (lookups.left <= 0) return fallback;
  lookups.left--;

  let items: SpotifyAlbumSimple[];
  try {
    const found = await getMusicClient(ctx.redis).search(`artist:"${artist.name.replace(/"/g, "")}"`, "album");
    items = found.albums?.items ?? [];
  } catch {
    // Most likely it's limiting us. Stop asking for the rest of this wall.
    lookups.left = 0;
    return fallback;
  }

  const byTitle = new Map<string, SpotifyAlbumSimple>();
  for (const a of items) {
    if (a.album_type !== "album" || !a.artists.some((ar) => ar.id === artist.id) || NOT_A_STUDIO_ALBUM.test(a.name)) continue;
    const key = normalize(a.name);
    const have = byTitle.get(key);
    // Prefer the original release's cover over a "Deluxe Edition" reissue of the same album.
    if (!have || (REISSUE.test(have.name) && !REISSUE.test(a.name))) byTitle.set(key, a);
  }
  const out = Array.from(byTitle.values()).map(toWallAlbum).filter((a) => a !== null);
  for (const a of fallback) if (!byTitle.has(normalize(a.title))) out.push(a);
  try {
    await ctx.redis.setex(cacheKey, ARTIST_CACHE_TTL, JSON.stringify(out));
  } catch {
    // cache write skipped
  }
  return out;
}

const compact = (s: string) => normalize(s).replace(/\s+/g, "");
const PLAYLIST_STYLE = /\b(vibes|playlist|mix|hits|essentials|lofi|lo-fi)\b|#\s*\d/i;

/** Albums for a genre: the hand-picked ones, or a plain-text search for a genre someone typed in themselves. */
async function genreAlbums(ctx: WallContext, genre: string, lookups: { left: number }): Promise<WallAlbum[]> {
  const known = GENRES.find((g) => normalize(g) === normalize(genre));
  if (known) return discoverAlbums(known);
  if (lookups.left <= 0) return [];
  lookups.left--;
  try {
    const found = await getMusicClient(ctx.redis).search(genre.toLowerCase(), "album");
    return (found.albums?.items ?? [])
      .filter(
        (a) =>
          a.album_type === "album" &&
          // Skip playlist-style uploads: albums called "Shoegaze", artists called "Citypopvibes", "Vibes #5".
          !compact(a.name).includes(compact(genre)) &&
          !a.artists.some((ar) => compact(ar.name).includes(compact(genre))) &&
          !PLAYLIST_STYLE.test(a.name) &&
          !NOT_A_STUDIO_ALBUM.test(a.name)
      )
      .map(toWallAlbum)
      .filter((a) => a !== null);
  } catch {
    return [];
  }
}

/** Takes one from each list in turn, so no single artist fills the top of the wall. */
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) {
    for (const l of lists) if (l[i] !== undefined) out.push(l[i]!);
  }
  return out;
}

type WallContext = Pick<Context, "db" | "redis">;

/** Names for artists we only know by Spotify id: from the hand-picked list, then our catalog, then Spotify. */
async function nameArtists(ctx: WallContext, ids: string[]): Promise<{ id: string; name: string }[]> {
  const names = new Map(WELL_KNOWN_ARTISTS.map((a) => [a.spotifyId, a.name]));
  const unknown = ids.filter((id) => !names.has(id));
  if (unknown.length > 0) {
    const rows = await ctx.db.select({ id: artists.spotifyId, name: artists.name }).from(artists).where(inArray(artists.spotifyId, unknown));
    for (const r of rows) names.set(r.id, r.name);
  }
  await mapLimit(ids.filter((id) => !names.has(id)), 2, async (id) => {
    try {
      names.set(id, (await getMusicClient(ctx.redis).getArtist(id)).name);
    } catch {
      // Left out of the wall.
    }
  });
  return ids.flatMap((id) => (names.has(id) ? [{ id, name: names.get(id)! }] : []));
}

/** Albums by these artists and in these genres, woven two-to-one so genres show up near the top, not only at the end. */
async function buildWall(ctx: WallContext, taste: { artists: { id: string; name: string }[]; genres: string[] }): Promise<WallAlbum[]> {
  const wall: WallAlbum[] = [];
  const seen = new Set<string>();
  const push = (a: WallAlbum | undefined) => {
    if (!a || wall.length >= WALL_MAX) return;
    const nameKey = `${normalize(a.artist)}|${normalize(a.title)}`;
    if (seen.has(a.spotifyId) || seen.has(nameKey)) return;
    seen.add(a.spotifyId).add(nameKey);
    wall.push(a);
  };

  const lookups = { left: MAX_LOOKUPS };
  const fromArtists = interleave(await mapLimit(taste.artists, 3, (a) => artistAlbums(ctx, a, lookups)));
  const fromGenres = interleave(await mapLimit(taste.genres, 2, (g) => genreAlbums(ctx, g, lookups)));

  for (let ai = 0, gi = 0; wall.length < WALL_MAX && (ai < fromArtists.length || gi < fromGenres.length); ) {
    push(fromArtists[ai++]);
    push(fromArtists[ai++]);
    push(fromGenres[gi++]);
  }
  return wall;
}

async function cacheGet(redis: { get(k: string): Promise<string | null> }, key: string) {
  try {
    return await redis.get(key);
  } catch {
    return null;
  }
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const onboardingRouter = router({
  /** What the welcome flow needs to render its first step. */
  status: protectedProcedure.query(async ({ ctx }) => {
    const [prefs, published] = await Promise.all([
      ctx.db.query.userMusicPreferences.findFirst({
        where: eq(userMusicPreferences.userId, ctx.user.id),
      }),
      ctx.db.query.albumEntries.findFirst({
        where: and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.status, "published")),
        columns: { id: true },
      }),
    ]);
    return {
      preferences: prefs ?? null,
      hasPublishedEntry: Boolean(published),
    };
  }),

  savePreferences: protectedProcedure
    .input(savePreferencesInputSchema)
    .mutation(async ({ input, ctx }) => {
      const values = {
        source: input.source,
        artistSpotifyIds: input.source === "artists" ? input.artistSpotifyIds : [],
        genres: input.source === "skipped" ? [] : input.genres,
        updatedAt: new Date(),
      };

      await ctx.db
        .insert(userMusicPreferences)
        .values({ userId: ctx.user.id, ...values })
        .onConflictDoUpdate({ target: userMusicPreferences.userId, set: values });

      return { ok: true };
    }),

  /**
   * The wall of albums to pick a first entry from, built from saved preferences.
   * Can come back short (or empty when preferences were skipped); the page tops it up.
   */
  getWall: protectedProcedure.query(async ({ ctx }) => {
    const [prefs, entries] = await Promise.all([
      ctx.db.query.userMusicPreferences.findFirst({
        where: eq(userMusicPreferences.userId, ctx.user.id),
      }),
      ctx.db
        .select({ spotifyId: albums.spotifyId, entryId: albumEntries.id, status: albumEntries.status })
        .from(albumEntries)
        .innerJoin(albums, eq(albums.id, albumEntries.albumId))
        .where(eq(albumEntries.userId, ctx.user.id)),
    ]);
    /** Spotify id → entry, for albums they've logged or started: opening one must not offer a blank form over it. */
    const byStatus = (status: "published" | "draft") =>
      Object.fromEntries(entries.filter((e) => e.status === status).map((e) => [e.spotifyId, e.entryId]));
    const mine = { logged: byStatus("published"), drafts: byStatus("draft") };
    if (!prefs || prefs.source === "skipped") return { albums: [] as WallAlbum[], source: prefs?.source ?? null, ...mine };

    const wall = await buildWall(ctx, { artists: await nameArtists(ctx, prefs.artistSpotifyIds), genres: prefs.genres });
    return { albums: wall, source: prefs.source, ...mine };
  }),

  /**
   * "For you" on the Browse page: albums they haven't logged, by artists whose albums they've rated
   * 3.5 stars or more and by the artists and genres they picked when they joined. Empty when there's nothing to go on.
   */
  getMyWall: protectedProcedure.query(async ({ ctx }) => {
    const [prefs, liked, logged] = await Promise.all([
      ctx.db.query.userMusicPreferences.findFirst({ where: eq(userMusicPreferences.userId, ctx.user.id) }),
      ctx.db
        .select({ id: artists.spotifyId, name: artists.name })
        .from(albumEntries)
        .innerJoin(albums, eq(albums.id, albumEntries.albumId))
        .innerJoin(artists, eq(artists.id, albums.artistId))
        .where(and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.status, "published"), gte(albumEntries.overallRating, 7)))
        .groupBy(artists.id)
        .orderBy(desc(sql`MAX(${albumEntries.overallRating})`), desc(sql`MAX(${albumEntries.publishedAt})`))
        .limit(MY_WALL_ARTISTS),
      ctx.db
        .select({ spotifyId: albums.spotifyId, title: albums.title, artist: artists.name })
        .from(albumEntries)
        .innerJoin(albums, eq(albums.id, albumEntries.albumId))
        .innerJoin(artists, eq(artists.id, albums.artistId))
        .where(and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.status, "published"))),
    ]);

    const likedIds = new Set(liked.map((a) => a.id));
    const picked = (prefs?.artistSpotifyIds ?? []).filter((id) => !likedIds.has(id)).slice(0, MY_WALL_ARTISTS - liked.length);
    const wall = await buildWall(ctx, { artists: [...liked, ...(await nameArtists(ctx, picked))], genres: prefs?.genres ?? [] });

    const nameKey = (a: { title: string; artist: string }) => `${normalize(a.artist)}|${normalize(a.title)}`;
    const loggedIds = new Set(logged.map((a) => a.spotifyId));
    const loggedNames = new Set(logged.map(nameKey));
    return { albums: wall.filter((a) => !loggedIds.has(a.spotifyId) && !loggedNames.has(nameKey(a))) };
  }),

  /** Marks onboarding as finished (or skipped). */
  complete: protectedProcedure.mutation(async ({ ctx }) => {
    const now = new Date();
    await ctx.db
      .insert(userMusicPreferences)
      .values({ userId: ctx.user.id, source: "skipped", completedAt: now })
      .onConflictDoUpdate({ target: userMusicPreferences.userId, set: { completedAt: now, updatedAt: now } });
    return { ok: true };
  }),
});
