import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { albumEntries, userMusicPreferences } from "@groovelog/db";
import type { UserMusicPreferences } from "@groovelog/db";
import { ONBOARDING_GENRES, savePreferencesInputSchema } from "@groovelog/validators";
import { protectedProcedure, router } from "../trpc";
import { getSpotifyClient } from "../lib/spotify";
import type { SpotifyAlbumSimple, SpotifyClient } from "../lib/spotify";
import { getTopAlbums, isLastfmAvailable, LastfmError } from "../lib/lastfm";
import type { LastfmTopAlbum } from "../lib/lastfm";

// ─── Types ────────────────────────────────────────────────────────────────────

export type WallAlbum = {
  spotifyId: string;
  title: string;
  artist: string;
  coverUrl: string;
  year: string | null;
  /** Last.fm play count, when the album came from the member's own scrobbles. */
  plays: number | null;
};

const WALL_MAX = 60;
const WALL_CACHE_TTL = 60 * 60; // 1 hour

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

function toWallAlbum(a: SpotifyAlbumSimple, plays: number | null = null): WallAlbum | null {
  const coverUrl = wallImage(a.images);
  if (!coverUrl) return null;
  return {
    spotifyId: a.id,
    title: cleanTitle(a.name),
    artist: a.artists[0]?.name ?? "",
    coverUrl,
    year: a.release_date ? a.release_date.slice(0, 4) : null,
    plays,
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

/** Finds the Spotify album for a Last.fm top album, or null when there's no confident match. */
async function matchOnSpotify(spotify: SpotifyClient, album: LastfmTopAlbum): Promise<SpotifyAlbumSimple | null> {
  const title = normalize(album.title);
  const artist = normalize(album.artist);
  try {
    // Apostrophes break Spotify's fielded search ("artist:D'Angelo" finds nothing), so drop them.
    const q = (v: string) => v.replace(/['’]/g, "");
    const res = await spotify.search(`album:${q(cleanTitle(album.title))} artist:${q(album.artist)}`, "album");
    const items = res.albums?.items ?? [];
    const sameArtist = items.filter((a) => a.artists.some((ar) => normalize(ar.name) === artist));
    return (
      sameArtist.find((a) => normalize(a.name) === title) ??
      sameArtist.find((a) => normalize(a.name).startsWith(title) || title.startsWith(normalize(a.name))) ??
      null
    );
  } catch (err) {
    console.warn("[onboarding] Spotify match failed for", album.title, err instanceof Error ? err.message : err);
    return null;
  }
}

/** Live records, remixes, compilations and split-disc releases: not what someone means by "an album I've heard". */
const NOT_A_STUDIO_ALBUM =
  /(\(|\[|-\s*)live\b|\blive$|\blive\s+(at|in|from|on)\b|\b(rmx|remix(es|ed)?)\b|\b(greatest hits|best of|anthology|b-sides|collection|demos)\b|\bdis[ck]\s*\d/i;

const REISSUE = /\b(deluxe|edition|remaster(ed)?|anniversary|expanded|super)\b/i;

/**
 * Up to `perArtist` albums by an artist, best known first. Spotify's search is
 * ranked by popularity (the artist-albums endpoint is newest-first and its
 * top-tracks endpoint is closed to this app), so search is the better source;
 * the discography listing is the fallback.
 */
async function artistAlbums(
  spotify: SpotifyClient,
  artist: { id: string; name?: string },
  perArtist: number
): Promise<SpotifyAlbumSimple[]> {
  const seen = new Set<string>();
  const out: SpotifyAlbumSimple[] = [];
  const take = (items: SpotifyAlbumSimple[]) => {
    for (const a of items) {
      if (out.length >= perArtist) return;
      if (a.album_type !== "album" || !a.artists.some((ar) => ar.id === artist.id)) continue;
      if (NOT_A_STUDIO_ALBUM.test(a.name)) continue;
      const key = normalize(a.name);
      if (seen.has(key)) {
        // Prefer the original release's cover over a "Deluxe Edition" reissue of the same album.
        const i = out.findIndex((o) => normalize(o.name) === key);
        if (i >= 0 && REISSUE.test(out[i]!.name) && !REISSUE.test(a.name)) out[i] = a;
        continue;
      }
      seen.add(key);
      out.push(a);
    }
  };

  try {
    const name = artist.name ?? (await spotify.getArtist(artist.id)).name;
    const q = `artist:"${name.replace(/"/g, "")}"`;
    const pages = await Promise.all([spotify.search(q, "album", 0), spotify.search(q, "album", 10)]);
    take(pages.flatMap((p) => p.albums?.items ?? []));
  } catch (err) {
    console.warn("[onboarding] album search failed for", artist.id, err instanceof Error ? err.message : err);
  }

  if (out.length < Math.min(2, perArtist)) {
    try {
      take((await spotify.getArtistAlbums(artist.id, 0, 10, "album")).items);
    } catch (err) {
      console.warn("[onboarding] artist albums failed for", artist.id, err instanceof Error ? err.message : err);
    }
  }
  return out;
}

const compact = (s: string) => normalize(s).replace(/\s+/g, "");
const PLAYLIST_STYLE = /\b(vibes|playlist|mix|hits|essentials|lofi|lo-fi)\b|#\s*\d/i;

/**
 * A handful of albums for one genre. Spotify's `genre:` filter now returns nothing for
 * most genres, so: the genre tile's own reference album first, then artists from the
 * genre filter where it still works, then a plain-text album search.
 */
async function genreAlbums(spotify: SpotifyClient, genre: string, exclude: Set<string>): Promise<SpotifyAlbumSimple[]> {
  const out: SpotifyAlbumSimple[] = [];
  const g = normalize(genre);

  const anchor = ONBOARDING_GENRES.find((t) => normalize(t.genre) === g);
  if (anchor) {
    const m = await matchOnSpotify(spotify, { title: anchor.album, artist: anchor.artist, plays: 0 });
    if (m) out.push(m);
  }

  try {
    const res = await spotify.search(`genre:"${genre.toLowerCase()}"`, "artist");
    const artists = (res.artists?.items ?? []).filter((a) => !exclude.has(a.id)).slice(0, 3);
    const lists = await mapLimit(artists, 3, (a) => artistAlbums(spotify, { id: a.id, name: a.name }, 2));
    out.push(...interleave(lists));
  } catch {
    // fall through to text search
  }

  if (out.length < 4) {
    try {
      const res = await spotify.search(genre, "album");
      out.push(
        ...(res.albums?.items ?? []).filter(
          (a) =>
            a.album_type === "album" &&
            // Skip playlist-style uploads: albums called "Shoegaze", artists called "Citypopvibes", "Vibes #5".
            !compact(a.name).includes(compact(genre)) &&
            !a.artists.some((ar) => compact(ar.name).includes(compact(genre))) &&
            !PLAYLIST_STYLE.test(a.name) &&
            !NOT_A_STUDIO_ALBUM.test(a.name)
        )
      );
    } catch {
      // nothing more to add
    }
  }
  return out.slice(0, 6);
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

async function buildWall(spotify: SpotifyClient, prefs: UserMusicPreferences): Promise<WallAlbum[]> {
  const wall: WallAlbum[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const push = (a: WallAlbum | null) => {
    if (!a || wall.length >= WALL_MAX) return;
    const nameKey = `${normalize(a.artist)}|${normalize(a.title)}`;
    if (seenIds.has(a.spotifyId) || seenNames.has(nameKey)) return;
    seenIds.add(a.spotifyId);
    seenNames.add(nameKey);
    wall.push(a);
  };

  // 1. Their own top albums from Last.fm, in play-count order.
  if (prefs.source === "lastfm" && prefs.lastfmUsername && prefs.lastfmPeriod) {
    const top = await getTopAlbums(prefs.lastfmUsername, prefs.lastfmPeriod, 50).catch(() => []);
    const matched = await mapLimit(top, 6, (a) => matchOnSpotify(spotify, a));
    matched.forEach((m, i) => m && push(toWallAlbum(m, top[i]!.plays)));
  }

  // 2 + 3. Albums by the artists they picked, and by a few artists from each genre they chose,
  // fetched together and woven two-to-one so genre picks show up near the top, not only at the end.
  const picked = new Set(prefs.artistSpotifyIds);
  const [artistLists, genreLists] = await Promise.all([
    prefs.artistSpotifyIds.length > 0
      ? (async () => {
          const budget = prefs.genres.length > 0 ? Math.round(WALL_MAX * 0.65) : WALL_MAX;
          const perArtist = Math.max(3, Math.ceil(budget / prefs.artistSpotifyIds.length));
          return mapLimit(prefs.artistSpotifyIds, 5, (id) => artistAlbums(spotify, { id }, perArtist));
        })()
      : Promise.resolve([] as SpotifyAlbumSimple[][]),
    prefs.genres.length > 0
      ? mapLimit(prefs.genres.slice(0, 6), 3, (g) => genreAlbums(spotify, g, picked))
      : Promise.resolve([] as SpotifyAlbumSimple[][]),
  ]);

  const fromArtists = interleave(artistLists);
  const fromGenres = interleave(genreLists);
  let ai = 0;
  let gi = 0;
  while (wall.length < WALL_MAX && (ai < fromArtists.length || gi < fromGenres.length)) {
    for (let k = 0; k < 2 && ai < fromArtists.length; k++) push(toWallAlbum(fromArtists[ai++]!));
    if (gi < fromGenres.length) push(toWallAlbum(fromGenres[gi++]!));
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
      lastfmAvailable: isLastfmAvailable(),
      preferences: prefs ?? null,
      hasPublishedEntry: Boolean(published),
    };
  }),

  savePreferences: protectedProcedure
    .input(savePreferencesInputSchema)
    .mutation(async ({ input, ctx }) => {
      // Check the Last.fm account before saving, so a typo gets caught on this step, not on an empty wall.
      if (input.source === "lastfm") {
        try {
          const top = await getTopAlbums(input.lastfmUsername, input.lastfmPeriod, 1);
          if (top.length === 0) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "That account has no albums scrobbled in that time. Try a longer period.",
            });
          }
        } catch (err) {
          if (err instanceof LastfmError) {
            throw new TRPCError({
              code: err.kind === "not_found" ? "BAD_REQUEST" : "SERVICE_UNAVAILABLE",
              message: err.message,
            });
          }
          throw err;
        }
      }

      const values = {
        source: input.source,
        lastfmUsername: input.source === "lastfm" ? input.lastfmUsername : null,
        lastfmPeriod: input.source === "lastfm" ? input.lastfmPeriod : null,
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
    const prefs = await ctx.db.query.userMusicPreferences.findFirst({
      where: eq(userMusicPreferences.userId, ctx.user.id),
    });
    if (!prefs || prefs.source === "skipped") return { albums: [] as WallAlbum[], source: prefs?.source ?? null };

    const cacheKey = `onboarding:wall:v5:${ctx.user.id}:${prefs.updatedAt.getTime()}`;
    const cached = await cacheGet(ctx.redis, cacheKey);
    if (cached) return { albums: JSON.parse(cached) as WallAlbum[], source: prefs.source };

    const albums = await buildWall(getSpotifyClient(ctx.redis), prefs);
    try {
      await ctx.redis.setex(cacheKey, WALL_CACHE_TTL, JSON.stringify(albums));
    } catch {
      // cache write skipped
    }
    return { albums, source: prefs.source };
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
