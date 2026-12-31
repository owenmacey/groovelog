import { unstable_cache } from "next/cache";
import { and, desc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { MUSICBRAINZ_IDS, usesMusicBrainz } from "@groovelog/validators/discover";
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

// Hand-picked albums that fill the cover wall behind the albums members have logged.
// Stored rather than fetched: album covers don't change, and a slow or failed Spotify
// call on the server used to leave the wall half empty (and cached that way for a day).
// To change the list, resolve new Spotify album IDs to title/artist/cover the same way.
const CURATED_COVERS: WallCover[] = [
  { key: "sp-3mH6qwIy9crq0I9YQbOuDf", title: "Blonde", artist: "Frank Ocean", coverUrl: "https://i.scdn.co/image/ab67616d00001e02c5649add07ed3720be9d5526" },
  { key: "sp-5vkqYmiPBYLaalcmjujWxK", title: "In Rainbows", artist: "Radiohead", coverUrl: "https://i.scdn.co/image/ab67616d00001e02de3c04b5fc750b68899b20a9" },
  { key: "sp-4xwx0x7k6c5VuThz5qVqmV", title: "The Velvet Underground & Nico", artist: "The Velvet Underground", coverUrl: "https://i.scdn.co/image/ab67616d00001e0298260c528e6eec9dd431c1d7" },
  { key: "sp-6GjwtEZcfenmOf6l18N7T7", title: "Kid A", artist: "Radiohead", coverUrl: "https://i.scdn.co/image/ab67616d00001e026c7112082b63beefffe40151" },
  { key: "sp-7ycBtnsMtyVbbwTfJwRjSP", title: "To Pimp A Butterfly", artist: "Kendrick Lamar", coverUrl: "https://i.scdn.co/image/ab67616d00001e02cdb645498cd3d8a2db4d05e1" },
  { key: "sp-0ETFjACtuP2ADo6LFhL6HN", title: "Abbey Road", artist: "The Beatles", coverUrl: "https://i.scdn.co/image/ab67616d00001e02dc30583ba717007b00cceb25" },
  { key: "sp-6Pp6qGEywDdofgFC1oFbSH", title: "Punisher", artist: "Phoebe Bridgers", coverUrl: "https://i.scdn.co/image/ab67616d00001e02a91b75c9ef65ed8d760ff600" },
  { key: "sp-2umoqwMrmjBBPeaqgYu6J9", title: "Purple Rain", artist: "Prince", coverUrl: "https://i.scdn.co/image/ab67616d00001e028a2ce3f148f57584269c3782" },
  { key: "sp-64xtjfsPHNHch0CZ7fPTjS", title: "Carrie & Lowell", artist: "Sufjan Stevens", coverUrl: "https://i.scdn.co/image/ab67616d00001e02820e2ac14772ae3162c6d479" },
  { key: "sp-07w0rG5TETcyihsEIZR3qG", title: "SOS", artist: "SZA", coverUrl: "https://i.scdn.co/image/ab67616d00001e02bc18bdade69ec5ef0bb25b17" },
  { key: "sp-2ANVost0y2y52ema1E9xAZ", title: "Thriller", artist: "Michael Jackson", coverUrl: "https://i.scdn.co/image/ab67616d00001e0232a7d87248d1b75463483df5" },
  { key: "sp-0Cuqhgy8vm96JEkBY3polk", title: "Titanic Rising", artist: "Weyes Blood", coverUrl: "https://i.scdn.co/image/ab67616d00001e020c64e752dec4c08362cc4a88" },
  { key: "sp-2v6ANhWhZBUKkg6pJJBs3B", title: "What's Going On", artist: "Marvin Gaye", coverUrl: "https://i.scdn.co/image/ab67616d00001e02b36949bee43217351961ffbc" },
  { key: "sp-19bQiwEKhXUBJWY6oV3KZk", title: "Madvillainy", artist: "Madvillain", coverUrl: "https://i.scdn.co/image/ab67616d00001e023e3bb917af94bd82074c5d47" },
  { key: "sp-3GH4IiI6jQAIvnHVdb5FB6", title: "Loveless", artist: "my bloody valentine", coverUrl: "https://i.scdn.co/image/ab67616d00001e0245d60424109af911a1a2b1ef" },
  { key: "sp-2guirTSEqLizK7j9i1MTTZ", title: "Nevermind", artist: "Nirvana", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e175a19e530c898d167d39bf" },
  { key: "sp-5zi7WsKlIiUXv09tbGLKsE", title: "IGOR", artist: "Tyler, The Creator", coverUrl: "https://i.scdn.co/image/ab67616d00001e0230a635de2bb0caa4e26f6abb" },
  { key: "sp-0fO1KemWL2uCCQmM22iKlj", title: "Fetch The Bolt Cutters", artist: "Fiona Apple", coverUrl: "https://i.scdn.co/image/ab67616d00001e0258e51e35730fcfd6e4aeef51" },
  { key: "sp-7dK54iZuOxXFarGhXwEXfF", title: "Lemonade", artist: "Beyoncé", coverUrl: "https://i.scdn.co/image/ab67616d00001e028db37bc9a58543471bee78c5" },
  { key: "sp-392p3shh2jkxUxY2VHvlH8", title: "channel ORANGE", artist: "Frank Ocean", coverUrl: "https://i.scdn.co/image/ab67616d00001e027aede4855f6d0d738012e2e5" },
  { key: "sp-0YtYaaO0aipyeQl0xhAWTO", title: "Since I Left You", artist: "The Avalanches", coverUrl: "https://i.scdn.co/image/ab67616d00001e024cc65c5ce55234c548a79d9d" },
  { key: "sp-79dL7FLiJFOO0EoehUHQBv", title: "Currents", artist: "Tame Impala", coverUrl: "https://i.scdn.co/image/ab67616d00001e029e1cfc756886ac782e363d79" },
  { key: "sp-1BZoqf8Zje5nGdwZhOjAtD", title: "The Miseducation of Lauryn Hill", artist: "Ms. Lauryn Hill", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e08b1250db5f75643f1508c9" },
  { key: "sp-7aNclGRxTysfh6z0d8671k", title: "Selected Ambient Works 85-92", artist: "Aphex Twin", coverUrl: "https://i.scdn.co/image/ab67616d00001e0238906032688bb13b135ce19a" },
  { key: "sp-5vBpIxm8ws6pWyVmTWiGE1", title: "Vespertine", artist: "Björk", coverUrl: "https://i.scdn.co/image/ab67616d00001e020f11c9a8ad1171690a975a26" },
  { key: "sp-1iRPiEYHIX2zpF8lkW54SK", title: "Untrue", artist: "Burial", coverUrl: "https://i.scdn.co/image/ab67616d00001e02cfa8bfee26d2e93b534353ee" },
  { key: "sp-4sW8Eql2e2kdRP1A1R1clG", title: "Turn On The Bright Lights", artist: "Interpol", coverUrl: "https://i.scdn.co/image/ab67616d00001e0214f8df9fb9c2d3056a994390" },
  { key: "sp-2yNaksHgeMQM9Quse463b5", title: "Is This It", artist: "The Strokes", coverUrl: "https://i.scdn.co/image/ab67616d00001e02a388a3f20d1bf2123249cc79" },
  { key: "sp-4tUVkNYSFrrEqqrxBQW9PN", title: "Endtroducing.....", artist: "DJ Shadow", coverUrl: "https://i.scdn.co/image/ab67616d00001e02c02294cf9b5ec88cd939a8a6" },
  { key: "sp-6ZB8qaR9JNuS0Q0bG1nbcH", title: "Funeral", artist: "Arcade Fire", coverUrl: "https://i.scdn.co/image/ab67616d00001e027870762a58313ad6f981d664" },
  { key: "sp-76290XdXVF9rPzGdNRWdCh", title: "Ctrl", artist: "SZA", coverUrl: "https://i.scdn.co/image/ab67616d00001e0206d56b057cce5797538a16d5" },
  { key: "sp-5fMlysqhFE0itGn4KezMBW", title: "Donuts", artist: "J Dilla", coverUrl: "https://i.scdn.co/image/ab67616d00001e0283bb78285449998bb974da45" },
  { key: "sp-21xp7NdU1ajmO1CX0w2Egd", title: "Ants From Up There", artist: "Black Country, New Road", coverUrl: "https://i.scdn.co/image/ab67616d00001e020f4b994c518581bf62157c38" },
  { key: "sp-5ceB3rxgXqIRpsOvVzTG28", title: "Aquemini", artist: "Outkast", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e2352cc20602d45e9a0e7617" },
  { key: "sp-2B87zXm9bOWvAJdkJBTpzF", title: "Melodrama", artist: "Lorde", coverUrl: "https://i.scdn.co/image/ab67616d00001e02f8553e18a11209d4becd0336" },
  { key: "sp-2lIZef4lzdvZkiiCzvPKj7", title: "BRAT", artist: "Charli xcx", coverUrl: "https://i.scdn.co/image/ab67616d00001e02f88b43d15fd14e9525338b59" },
  { key: "sp-097eYvf9NKjFnv4xA9s2oV", title: "Back To Black", artist: "Amy Winehouse", coverUrl: "https://i.scdn.co/image/ab67616d00001e02dc65d5638a3de4a0bdf3c05f" },
  { key: "sp-5G5UwqPsxDKpxJLX4xsyuh", title: "Hounds Of Love", artist: "Kate Bush", coverUrl: "https://i.scdn.co/image/ab67616d00001e02ad08f4b38efbff0c0da0f252" },
  { key: "sp-6vQB3ZBxnQPP3jQcGV2qzg", title: "Disintegration", artist: "The Cure", coverUrl: "https://i.scdn.co/image/ab67616d00001e025eaaa770d39591fd91b2b03b" },
  { key: "sp-49MNmJhZQewjt06rpwp6QR", title: "Mezzanine", artist: "Massive Attack", coverUrl: "https://i.scdn.co/image/ab67616d00001e022fcb0a3c7a66e516b11cd26e" },
  { key: "sp-3kEtdS2pH6hKcMU9Wioob1", title: "Illmatic", artist: "Nas", coverUrl: "https://i.scdn.co/image/ab67616d00001e0271d840defb002ed3b180f7cd" },
  { key: "sp-5Dgqy4bBg09Rdw7CQM545s", title: "Unknown Pleasures", artist: "Joy Division", coverUrl: "https://i.scdn.co/image/ab67616d00001e0227cc8b0ed297111f53009772" },
  { key: "sp-1vz94WpXDVYIEGja8cjFNa", title: "Blue", artist: "Joni Mitchell", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e79dc1438d650f426b5e99a7" },
  { key: "sp-2CNEkSE8TADXRT2AzcEt1b", title: "Pet Sounds", artist: "The Beach Boys", coverUrl: "https://i.scdn.co/image/ab67616d00001e0250eb0c521d2d3b2f599bff04" },
  { key: "sp-5Y0p2XCgRRIjna91aQE8q7", title: "The Queen Is Dead", artist: "The Smiths", coverUrl: "https://i.scdn.co/image/ab67616d00001e026236778a208a15eb71079601" },
  { key: "sp-1p12OAWwudgMqfMzjMvl2a", title: "The Low End Theory", artist: "A Tribe Called Quest", coverUrl: "https://i.scdn.co/image/ab67616d00001e02f38c6b37a21334e22005b1f7" },
  { key: "sp-2HTbQ0RHwukKVXAlTmCZP2", title: "Ready to Die", artist: "The Notorious B.I.G.", coverUrl: "https://i.scdn.co/image/ab67616d00001e020f51e29700232d57fe8a0830" },
  { key: "sp-53eHm1f3sFiSzWMaKOl98Z", title: "Souvlaki", artist: "Slowdive", coverUrl: "https://i.scdn.co/image/ab67616d00001e02f6e31941d10e4819d290af41" },
  { key: "sp-3Q0zkOZEOC855ErOOJ1AdO", title: "Bitches Brew", artist: "Miles Davis", coverUrl: "https://i.scdn.co/image/ab67616d00001e023f29c5269be5a4e9c4611d7a" },
  { key: "sp-2lO9yuuIDgBpSJzxTh3ai8", title: "Voodoo", artist: "D'Angelo", coverUrl: "https://i.scdn.co/image/ab67616d00001e022b3dc336a7a69293c25d9ade" },
  { key: "sp-4m2880jivSbbyEGAKfITCa", title: "Random Access Memories", artist: "Daft Punk", coverUrl: "https://i.scdn.co/image/ab67616d00001e029b9b36b0e22870b9f542d937" },
  { key: "sp-3539EbNgIdEDGBKkUf4wno", title: "Dummy", artist: "Portishead", coverUrl: "https://i.scdn.co/image/ab67616d00001e02dc20397b139223620af148f6" },
  { key: "sp-0qWcLfCZ8wtcoOdX14oGNI", title: "Stranger in the Alps", artist: "Phoebe Bridgers", coverUrl: "https://i.scdn.co/image/ab67616d00001e026c26e4a2e4df94a55591c48f" },
  { key: "sp-79ONNoS4M9tfIA1mYLBYVX", title: "Mr. Morale & The Big Steppers", artist: "Kendrick Lamar", coverUrl: "https://i.scdn.co/image/ab67616d00001e022e02117d76426a08ac7c174f" },
  { key: "sp-17q5eeNk3HAjX1gzQnkTX7", title: "In the Aeroplane Over the Sea", artist: "Neutral Milk Hotel", coverUrl: "https://i.scdn.co/image/ab67616d00001e02bc1e41eed3ddbdfff6f2d74b" },
  { key: "sp-5XpEKORZ4y6OrCZSKsi46A", title: "Norman Fucking Rockwell!", artist: "Lana Del Rey", coverUrl: "https://i.scdn.co/image/ab67616d00001e02879e9318cb9f4e05ee552ac9" },
  { key: "sp-7yQtjAjhtNi76KRu05XWFS", title: "Grace", artist: "Jeff Buckley", coverUrl: "https://i.scdn.co/image/ab67616d00001e02afc2d1d2c8703a10aeded0af" },
  { key: "sp-1R8kkopLT4IAxzMMkjic6X", title: "Sound of Silver", artist: "LCD Soundsystem", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e6272ad26e7a55bc342a6dd0" },
  { key: "sp-5lEphbceIgaK1XxWeSrC9E", title: "Heaven or Las Vegas", artist: "Cocteau Twins", coverUrl: "https://i.scdn.co/image/ab67616d00001e02fe6211303e796f3d5b7a0e02" },
  { key: "sp-0rPtXOMN42nsLDiShvGamv", title: "Yankee Hotel Foxtrot", artist: "Wilco", coverUrl: "https://i.scdn.co/image/ab67616d00001e0227f0b3e25bfd979d8ae1d54b" },
  { key: "sp-20r762YmB5HeofjMCiPMLv", title: "My Beautiful Dark Twisted Fantasy", artist: "Kanye West", coverUrl: "https://i.scdn.co/image/ab67616d00001e02d9194aa18fa4c9362b47464f" },
  { key: "sp-0BwWUstDMUbgq2NYONRqlu", title: "Rumours", artist: "Fleetwood Mac", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e52a59a28efa4773dd2bfe1b" },
  { key: "sp-0vxg8oJKDu3i0bXQu7vEpi", title: "Blackstar", artist: "David Bowie", coverUrl: "https://i.scdn.co/image/ab67616d00001e02edaa573d262bc9eddca6519b" },
  { key: "sp-3AQgdwMNCiN7awXch5fAaG", title: "Remain in Light", artist: "Talking Heads", coverUrl: "https://i.scdn.co/image/ab67616d00001e02e56fa8c916dc6ce419dcf557" },
  { key: "sp-3cADvHRdKniF9ELCn1zbGH", title: "Mama's Gun", artist: "Erykah Badu", coverUrl: "https://i.scdn.co/image/ab67616d00001e020d934cb462fae5a26f829efb" },
];

const WALL_SIZE = 72;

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

/** The curated covers. Async so callers can treat it like the other loaders. */
export async function getCuratedCovers(): Promise<WallCover[]> {
  if (!usesMusicBrainz) return CURATED_COVERS;
  return CURATED_COVERS.flatMap((c) => {
    const mbid = MUSICBRAINZ_IDS.get(c.key.slice(3));
    return mbid ? [{ ...c, coverUrl: `https://coverartarchive.org/release-group/${mbid}/front-250` }] : [];
  });
}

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
    // Not "no-store": that throws Dynamic Server Usage on statically built pages like the
    // homepage. Spotify tokens last an hour, so reuse one for 50 minutes.
    next: { revalidate: 3000 },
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
      next: { revalidate: 60 * 60 * 24 },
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
    getCuratedCovers(),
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
  // Duplicates between logged and curated can leave it a few short; repeat covers so the
  // last row is never ragged (72 fills whole rows at 4, 6 and 8 columns, and the first 6 moving rows of 12).
  const distinct = wall.length;
  for (let i = 0; distinct > 0 && wall.length < WALL_SIZE; i++) {
    const c = wall[i % distinct]!;
    wall.push({ ...c, key: `${c.key}-again-${i}` });
  }

  return { wall, showcase, tryAlbum, diary, reviews };
}
