import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { albums, artists, tracks } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { searchDiscover } from "@groovelog/validators/discover";

type AlbumRow = typeof albums.$inferSelect;
type ArtistRow = typeof artists.$inferSelect;
type TrackRow = typeof tracks.$inferSelect;
export type LocalResults = {
  albums: { album: AlbumRow; artist: ArtistRow }[];
  artists: ArtistRow[];
  tracks: { track: TrackRow; album: AlbumRow; artist: ArtistRow }[];
};

/**
 * Search without Spotify, for when it's turning us away: everything already in our catalog plus a
 * hand-picked list of well-known albums. Every word has to appear in the title or the artist's name.
 */
export async function searchLocal(db: DB, query: string, type: "album" | "artist" | "track"): Promise<LocalResults> {
  const typed = query.trim().replace(/[\\%_]/g, "\\$&"); // LIKE treats these as wildcards.
  const words = typed.split(/\s+/).filter(Boolean).slice(0, 8);
  const none: LocalResults = { albums: [], artists: [], tracks: [] };
  if (words.length === 0) return none;

  const matches = (text: SQL) => and(...words.map((w) => sql`${text} ILIKE ${`%${w}%`}`));
  /** Exact titles, then titles that start with what was typed, then the rest. */
  const closestFirst = (title: SQL) => sql`(${title} ILIKE ${typed}) DESC, (${title} ILIKE ${`${typed}%`}) DESC`;
  const now = new Date();
  const artistRow = (spotifyId: string, name: string, imageUrl: string | null): ArtistRow => ({
    id: `picked:${spotifyId || name}`, spotifyId, mbid: null, name, imageUrl, genres: [], popularity: 0, createdAt: now, updatedAt: now,
  });

  if (type === "track") {
    const rows = await db
      .select({ track: tracks, album: albums, artist: artists })
      .from(tracks)
      .innerJoin(albums, eq(albums.id, tracks.albumId))
      .innerJoin(artists, eq(artists.id, tracks.artistId))
      .where(matches(sql`(${tracks.title} || ' ' || ${artists.name})`))
      .orderBy(closestFirst(sql`${tracks.title}`))
      .limit(20);
    return { ...none, tracks: rows };
  }

  const picked = searchDiscover(query);
  if (type === "artist") {
    const rows = await db
      .select()
      .from(artists)
      .where(matches(sql`${artists.name}`))
      .orderBy(closestFirst(sql`${artists.name}`), desc(artists.popularity))
      .limit(12);
    // The picked ones always have a photo, so they win over a saved copy without one.
    const pickedIds = new Set(picked.artists.map((a) => a.spotifyId));
    const pickedNames = new Set(picked.artists.map((a) => a.name.toLowerCase()));
    const exact = (a: ArtistRow) => Number(a.name.toLowerCase() === query.trim().toLowerCase());
    return {
      ...none,
      artists: [
        ...picked.artists.map((a) => artistRow(a.spotifyId, a.name, a.imageUrl)),
        // Same name but no photo is nearly always a lookalike profile.
        ...rows.filter((a) => !pickedIds.has(a.spotifyId) && (a.imageUrl !== null || !pickedNames.has(a.name.toLowerCase()))),
      ].sort((a, b) => exact(b) - exact(a)),
    };
  }

  const rows = await db
    .select({ album: albums, artist: artists })
    .from(albums)
    .innerJoin(artists, eq(artists.id, albums.artistId))
    .where(matches(sql`(${albums.title} || ' ' || ${artists.name})`))
    .orderBy(closestFirst(sql`${albums.title}`), sql`(${albums.albumType} = 'album') DESC`, desc(artists.popularity))
    .limit(30);
  const saved = new Set(rows.map((r) => r.album.spotifyId));
  return {
    ...none,
    albums: [
      ...rows,
      ...picked.albums
        .filter((a) => !saved.has(a.spotifyId))
        .map((a) => ({
          album: {
            id: `picked:${a.spotifyId}`, spotifyId: a.spotifyId, mbid: null, title: a.title, artistId: "", releaseDate: a.year,
            coverUrl: a.coverUrl, totalTracks: 0, albumType: "album" as const, createdAt: now, updatedAt: now,
          },
          artist: artistRow("", a.artist, null),
        })),
    ].slice(0, 30),
  };
}
