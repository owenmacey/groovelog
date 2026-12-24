import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { albums, artists, tracks } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { searchDiscover } from "@groovelog/validators/discover";

/**
 * Search without Spotify, for when it's turning us away: everything already in our catalog plus the
 * hand-picked albums on the Browse page. Every word has to appear in the title or the artist's name.
 */
export async function searchLocal(db: DB, query: string) {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    // LIKE treats these as wildcards.
    .map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  const matches = (text: SQL) => and(...words.map((w) => sql`${text} ILIKE ${w}`));
  const typed = query.replace(/[\\%_]/g, "\\$&");
  /** Exact titles, then titles that start with what was typed, then the rest. */
  const closestFirst = (title: SQL) => sql`(${title} ILIKE ${typed}) DESC, (${title} ILIKE ${`${typed}%`}) DESC`;

  const [albumRows, artistRows, trackRows] = await Promise.all([
    db
      .select({
        spotifyId: albums.spotifyId,
        title: albums.title,
        coverUrl: albums.coverUrl,
        releaseDate: albums.releaseDate,
        artist: { spotifyId: artists.spotifyId, name: artists.name },
      })
      .from(albums)
      .innerJoin(artists, eq(artists.id, albums.artistId))
      .where(and(matches(sql`(${albums.title} || ' ' || ${artists.name})`), sql`${albums.coverUrl} IS NOT NULL`))
      .orderBy(closestFirst(sql`${albums.title}`), sql`(${albums.albumType} = 'album') DESC`, desc(artists.popularity))
      .limit(30),
    db
      .select({ spotifyId: artists.spotifyId, name: artists.name, imageUrl: artists.imageUrl })
      .from(artists)
      .where(and(matches(sql`${artists.name}`), sql`${artists.imageUrl} IS NOT NULL`))
      .orderBy(closestFirst(sql`${artists.name}`), desc(artists.popularity))
      .limit(12),
    db
      .select({
        spotifyId: tracks.spotifyId,
        title: tracks.title,
        artist: artists.name,
        albumTitle: albums.title,
        coverUrl: albums.coverUrl,
      })
      .from(tracks)
      .innerJoin(albums, eq(albums.id, tracks.albumId))
      .innerJoin(artists, eq(artists.id, tracks.artistId))
      .where(matches(sql`(${tracks.title} || ' ' || ${artists.name})`))
      .orderBy(closestFirst(sql`${tracks.title}`))
      .limit(20),
  ]);

  const picked = searchDiscover(query);
  const haveAlbums = new Set(albumRows.map((a) => a.spotifyId));
  const haveArtists = new Set(artistRows.map((a) => a.spotifyId));
  return {
    albums: [
      ...albumRows.map(({ artist, ...album }) => ({ album, artist })),
      ...picked.albums
        .filter((a) => !haveAlbums.has(a.spotifyId))
        .map((a) => ({
          album: { spotifyId: a.spotifyId, title: a.title, coverUrl: a.coverUrl as string | null, releaseDate: a.year },
          artist: { spotifyId: "", name: a.artist },
        })),
    ].slice(0, 30),
    artists: [...artistRows, ...picked.artists.filter((a) => !haveArtists.has(a.spotifyId))]
      .sort((a, b) => Number(b.name.toLowerCase() === query.toLowerCase()) - Number(a.name.toLowerCase() === query.toLowerCase()))
      .slice(0, 12),
    tracks: trackRows,
  };
}

/** Database ids for Spotify albums we've saved, for looking up their ratings. */
export async function savedAlbums(db: DB, spotifyIds: string[]) {
  if (spotifyIds.length === 0) return [];
  return db.select({ id: albums.id, spotifyId: albums.spotifyId }).from(albums).where(inArray(albums.spotifyId, spotifyIds));
}
