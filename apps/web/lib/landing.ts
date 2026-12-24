import { unstable_cache } from "next/cache";
import { and, desc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { getDb, albumEntries, albums, artists, ratings, tracks, users } from "@groovelog/db";

/**
 * Data for the public landing page. Everything here is real:
 * - cover wall: albums people have logged on Groovelog, topped up with a
 *   hand-picked list of albums pulled live from Spotify (no claims attached);
 * - showcase: the most complete published entry (overall rating, review,
 *   track-by-track ratings);
 * - diary: that listener's latest published entries;
 * - reviews: other listeners' recent published reviews.
 * Each community section is empty (and hidden) when the data isn't there.
 */

export type WallCover = { key: string; title: string; artist: string; coverUrl: string };

export type ShowcaseTrack = { id: string; title: string; trackNumber: number; discNumber: number; durationMs: number; rating: number };

export type Showcase = {
  entryId: string;
  overallRating: number | null;
  reviewBody: string | null;
  listenedAt: string | null;
  publishedAt: string | null;
  album: { id: string; title: string; artist: string; coverUrl: string | null; releaseYear: string | null; totalTracks: number };
  user: { username: string; displayName: string; avatarUrl: string | null; isDayOne: boolean };
  tracks: ShowcaseTrack[];
};

export type DiaryRow = {
  entryId: string;
  /** ISO string; dates cross the server/client boundary as strings. */
  date: string | null;
  overallRating: number | null;
  trackRatingCount: number;
  album: { id: string; title: string; artist: string; coverUrl: string | null };
};

export type ReviewCard = {
  entryId: string;
  overallRating: number | null;
  reviewBody: string;
  album: { title: string; artist: string; coverUrl: string | null };
  user: { username: string; displayName: string; avatarUrl: string | null };
};

export type TryAlbum = {
  title: string;
  artist: string;
  coverUrl: string | null;
  releaseYear: string | null;
  totalTracks: number;
  tracks: Array<{ id: string; title: string; trackNumber: number; durationMs: number }>;
};

export type LandingData = {
  wall: WallCover[];
  showcase: Showcase | null;
  /** Only filled when there is no showcase entry: a real album to try rating (nothing is saved). */
  tryAlbum: TryAlbum | null;
  diary: DiaryRow[];
  reviews: ReviewCard[];
};

// Hand-picked albums used to fill the cover wall while the community is small.
const CURATED_ALBUM_IDS = [
  "3mH6qwIy9crq0I9YQbOuDf", "5vkqYmiPBYLaalcmjujWxK", "6GjwtEZcfenmOf6l18N7T7", "7ycBtnsMtyVbbwTfJwRjSP",
  "6Pp6qGEywDdofgFC1oFbSH", "64xtjfsPHNHch0CZ7fPTjS", "07w0rG5TETcyihsEIZR3qG", "0Cuqhgy8vm96JEkBY3polk",
  "19bQiwEKhXUBJWY6oV3KZk", "3GH4IiI6jQAIvnHVdb5FB6", "5zi7WsKlIiUXv09tbGLKsE", "0fO1KemWL2uCCQmM22iKlj",
  "392p3shh2jkxUxY2VHvlH8", "79dL7FLiJFOO0EoehUHQBv", "1BZoqf8Zje5nGdwZhOjAtD", "5vBpIxm8ws6pWyVmTWiGE1",
  "4sW8Eql2e2kdRP1A1R1clG", "2yNaksHgeMQM9Quse463b5", "6ZB8qaR9JNuS0Q0bG1nbcH", "76290XdXVF9rPzGdNRWdCh",
  "21xp7NdU1ajmO1CX0w2Egd", "2B87zXm9bOWvAJdkJBTpzF", "2lIZef4lzdvZkiiCzvPKj7", "5G5UwqPsxDKpxJLX4xsyuh",
  "49MNmJhZQewjt06rpwp6QR", "3kEtdS2pH6hKcMU9Wioob1", "1vz94WpXDVYIEGja8cjFNa", "2CNEkSE8TADXRT2AzcEt1b",
  "1p12OAWwudgMqfMzjMvl2a", "53eHm1f3sFiSzWMaKOl98Z", "3Q0zkOZEOC855ErOOJ1AdO", "4m2880jivSbbyEGAKfITCa",
  "0qWcLfCZ8wtcoOdX14oGNI", "79ONNoS4M9tfIA1mYLBYVX", "5XpEKORZ4y6OrCZSKsi46A", "7yQtjAjhtNi76KRu05XWFS",
  "5lEphbceIgaK1XxWeSrC9E", "20r762YmB5HeofjMCiPMLv", "0BwWUstDMUbgq2NYONRqlu", "3AQgdwMNCiN7awXch5fAaG",
];

const WALL_SIZE = 48;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise.catch((err) => {
      console.warn("[landing] query failed:", err instanceof Error ? err.message : err);
      return fallback;
    }),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/** Strips "(Deluxe Edition)"-style suffixes so the wall reads like a shelf, not a catalogue. */
function cleanTitle(title: string): string {
  return title.replace(/\s*[([][^)\]]*(deluxe|edition|remaster|anniversary|version|expanded)[^)\]]*[)\]]/gi, "").trim();
}

export const getCuratedCovers = unstable_cache(
  async (): Promise<WallCover[]> => {
    const access_token = await getSpotifyToken();
    if (!access_token) return [];

    const out: WallCover[] = [];
    for (let i = 0; i < CURATED_ALBUM_IDS.length; i += 20) {
      const ids = CURATED_ALBUM_IDS.slice(i, i + 20).join(",");
      const res = await fetch(`https://api.spotify.com/v1/albums?ids=${ids}`, {
        headers: { Authorization: `Bearer ${access_token}` },
        cache: "no-store",
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        albums: Array<{ id: string; name: string; artists: Array<{ name: string }>; images: Array<{ url: string; width: number | null }> } | null>;
      };
      for (const a of json.albums) {
        if (!a) continue;
        const img = [...a.images].sort((x, y) => (x.width ?? 0) - (y.width ?? 0)).find((im) => (im.width ?? 0) >= 300) ?? a.images[0];
        if (!img) continue;
        out.push({ key: `sp-${a.id}`, title: cleanTitle(a.name), artist: a.artists[0]?.name ?? "", coverUrl: img.url });
      }
    }
    return out;
  },
  ["landing-curated-covers-v1"],
  { revalidate: 60 * 60 * 24 }
);

export async function getSpotifyToken(): Promise<string | null> {
  const id = process.env["SPOTIFY_CLIENT_ID"];
  const secret = process.env["SPOTIFY_CLIENT_SECRET"];
  if (!id || !secret) return null;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) return null;
  return ((await res.json()) as { access_token: string }).access_token;
}

const TRY_ALBUM_ID = "3mH6qwIy9crq0I9YQbOuDf"; // Blonde, Frank Ocean

const getTryAlbum = unstable_cache(
  async (): Promise<TryAlbum | null> => {
    const token = await getSpotifyToken();
    if (!token) return null;
    const res = await fetch(`https://api.spotify.com/v1/albums/${TRY_ALBUM_ID}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const a = (await res.json()) as {
      name: string;
      release_date?: string;
      total_tracks: number;
      artists: Array<{ name: string }>;
      images: Array<{ url: string; width: number | null }>;
      tracks: { items: Array<{ id: string; name: string; track_number: number; duration_ms: number }> };
    };
    const img = [...a.images].sort((x, y) => (y.width ?? 0) - (x.width ?? 0))[0];
    return {
      title: cleanTitle(a.name),
      artist: a.artists[0]?.name ?? "",
      coverUrl: img?.url ?? null,
      releaseYear: a.release_date?.slice(0, 4) ?? null,
      totalTracks: a.total_tracks,
      tracks: a.tracks.items.map((t) => ({ id: t.id, title: t.name, trackNumber: t.track_number, durationMs: t.duration_ms })),
    };
  },
  ["landing-try-album-v1"],
  { revalidate: 60 * 60 * 24 }
);

async function getLoggedCovers(): Promise<WallCover[]> {
  const db = getDb();
  const rows = await db
    .select({
      id: albums.id,
      title: albums.title,
      coverUrl: albums.coverUrl,
      artist: artists.name,
      lastLogged: sql<Date>`MAX(${albumEntries.publishedAt})`,
    })
    .from(albumEntries)
    .innerJoin(albums, eq(albums.id, albumEntries.albumId))
    .innerJoin(artists, eq(artists.id, albums.artistId))
    .where(and(eq(albumEntries.status, "published"), isNotNull(albums.coverUrl)))
    .groupBy(albums.id, artists.name)
    .orderBy(desc(sql`MAX(${albumEntries.publishedAt})`))
    .limit(WALL_SIZE);
  return rows.map((r) => ({ key: `db-${r.id}`, title: cleanTitle(r.title), artist: r.artist, coverUrl: r.coverUrl as string }));
}

async function getShowcase(): Promise<Showcase | null> {
  const db = getDb();
  // The most complete published entry: most track ratings, then a written review, then most recent.
  const [best] = await db
    .select({
      entryId: albumEntries.id,
      trackCount: sql<number>`COUNT(${ratings.id})::int`,
    })
    .from(albumEntries)
    .innerJoin(ratings, and(eq(ratings.albumEntryId, albumEntries.id), eq(ratings.targetType, "track")))
    .where(and(eq(albumEntries.status, "published"), isNotNull(albumEntries.overallRating)))
    .groupBy(albumEntries.id)
    .orderBy(
      desc(sql`(CASE WHEN length(coalesce(${albumEntries.reviewBody}, '')) > 40 THEN 1 ELSE 0 END)`),
      desc(sql`COUNT(${ratings.id})`),
      desc(albumEntries.publishedAt)
    )
    .limit(1);
  if (!best || best.trackCount < 3) return null;

  const entry = await db.query.albumEntries.findFirst({
    where: eq(albumEntries.id, best.entryId),
    with: {
      album: { with: { artist: true } },
      user: { columns: { username: true, displayName: true, avatarUrl: true, isDayOne: true } },
    },
  });
  if (!entry) return null;

  const trackRows = await db
    .select({
      id: tracks.id,
      title: tracks.title,
      trackNumber: tracks.trackNumber,
      discNumber: tracks.discNumber,
      durationMs: tracks.durationMs,
      rating: ratings.rating,
    })
    .from(ratings)
    .innerJoin(tracks, eq(tracks.id, ratings.targetId))
    .where(and(eq(ratings.albumEntryId, entry.id), eq(ratings.targetType, "track")))
    .orderBy(tracks.discNumber, tracks.trackNumber);

  return {
    entryId: entry.id,
    overallRating: entry.overallRating,
    reviewBody: entry.reviewBody,
    listenedAt: entry.listenedAt,
    publishedAt: entry.publishedAt?.toISOString() ?? null,
    album: {
      id: entry.album.id,
      title: entry.album.title,
      artist: entry.album.artist.name,
      coverUrl: entry.album.coverUrl,
      releaseYear: entry.album.releaseDate?.slice(0, 4) ?? null,
      totalTracks: entry.album.totalTracks,
    },
    user: entry.user,
    tracks: trackRows,
  };
}

async function getDiary(username: string): Promise<DiaryRow[]> {
  const db = getDb();
  const user = await db.query.users.findFirst({ where: eq(users.username, username), columns: { id: true } });
  if (!user) return [];
  const rows = await db
    .select({
      entryId: albumEntries.id,
      publishedAt: albumEntries.publishedAt,
      listenedAt: albumEntries.listenedAt,
      overallRating: albumEntries.overallRating,
      albumId: albums.id,
      title: albums.title,
      coverUrl: albums.coverUrl,
      artist: artists.name,
      trackRatingCount: sql<number>`(SELECT COUNT(*)::int FROM ${ratings} r WHERE r.album_entry_id = ${albumEntries.id} AND r.target_type = 'track')`,
    })
    .from(albumEntries)
    .innerJoin(albums, eq(albums.id, albumEntries.albumId))
    .innerJoin(artists, eq(artists.id, albums.artistId))
    .where(and(eq(albumEntries.userId, user.id), eq(albumEntries.status, "published")))
    .orderBy(desc(sql`coalesce(${albumEntries.listenedAt}::timestamp, ${albumEntries.publishedAt})`))
    .limit(6);
  return rows.map((r) => ({
    entryId: r.entryId,
    date: r.listenedAt ?? r.publishedAt?.toISOString() ?? null,
    overallRating: r.overallRating,
    trackRatingCount: r.trackRatingCount,
    album: { id: r.albumId, title: r.title, artist: r.artist, coverUrl: r.coverUrl },
  }));
}

async function getReviews(excludeUsername: string | null, excludeEntryId: string | null): Promise<ReviewCard[]> {
  const db = getDb();
  const conditions = [
    eq(albumEntries.status, "published"),
    sql`length(coalesce(${albumEntries.reviewBody}, '')) > 30`,
  ];
  if (excludeEntryId) conditions.push(ne(albumEntries.id, excludeEntryId));
  const rows = await db.query.albumEntries.findMany({
    where: and(...conditions),
    orderBy: [desc(albumEntries.publishedAt)],
    limit: 12,
    with: {
      album: { with: { artist: true } },
      user: { columns: { username: true, displayName: true, avatarUrl: true } },
    },
  });
  // Prefer other listeners; one review per person keeps the section from being one voice.
  const seen = new Set<string>();
  const others = rows.filter((r) => r.user.username !== excludeUsername);
  const picked: ReviewCard[] = [];
  for (const r of others) {
    if (seen.has(r.user.username)) continue;
    seen.add(r.user.username);
    picked.push({
      entryId: r.id,
      overallRating: r.overallRating,
      reviewBody: r.reviewBody as string,
      album: { title: r.album.title, artist: r.album.artist.name, coverUrl: r.album.coverUrl },
      user: r.user,
    });
    if (picked.length === 3) break;
  }
  return picked;
}

export async function getLandingData(): Promise<LandingData> {
  const [logged, curated, showcase] = await Promise.all([
    withTimeout(getLoggedCovers(), 4000, [] as WallCover[]),
    withTimeout(getCuratedCovers(), 6000, [] as WallCover[]),
    withTimeout(getShowcase(), 4000, null),
  ]);

  const [diary, reviews, tryAlbum] = await Promise.all([
    showcase ? withTimeout(getDiary(showcase.user.username), 4000, [] as DiaryRow[]) : Promise.resolve([] as DiaryRow[]),
    withTimeout(getReviews(showcase?.user.username ?? null, showcase?.entryId ?? null), 4000, [] as ReviewCard[]),
    showcase ? Promise.resolve(null) : withTimeout(getTryAlbum(), 6000, null),
  ]);

  // Logged albums first, then curated, de-duplicated by title+artist.
  const seen = new Set<string>();
  const wall: WallCover[] = [];
  for (const c of [...logged, ...curated]) {
    const k = `${c.title.toLowerCase()}|${c.artist.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    wall.push(c);
    if (wall.length === WALL_SIZE) break;
  }

  return { wall, showcase, tryAlbum, diary, reviews };
}
