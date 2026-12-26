import { and, asc, eq } from "drizzle-orm";
import { getDb, albumEntries, ratings, tracks } from "@groovelog/db";

/** Everything the share card shows, from one published entry. Drafts never get a card. */
export type CardData = {
  entryId: string;
  overallRating: number | null;
  album: { title: string; artist: string; year: string | null; coverUrl: string | null; totalTracks: number };
  user: { username: string; displayName: string };
  /** Every track on the album, in tracklist order, with this member's rating where they gave one. */
  tracks: CardTrack[];
};

export type CardTrack = { title: string; trackNumber: number; discNumber: number; rating: number | null; isFavourite: boolean };

export async function getCardData(entryId: string): Promise<CardData | null> {
  const db = getDb();
  const entry = await db.query.albumEntries.findFirst({
    where: and(eq(albumEntries.id, entryId), eq(albumEntries.status, "published")),
    with: {
      album: { with: { artist: true } },
      user: { columns: { username: true, displayName: true } },
    },
  });
  if (!entry) return null;

  const [albumTracks, rated] = await Promise.all([
    db
      .select({ id: tracks.id, title: tracks.title, trackNumber: tracks.trackNumber, discNumber: tracks.discNumber })
      .from(tracks)
      .where(eq(tracks.albumId, entry.albumId))
      .orderBy(asc(tracks.discNumber), asc(tracks.trackNumber)),
    db
      .select({ trackId: ratings.targetId, rating: ratings.rating })
      .from(ratings)
      .where(and(eq(ratings.albumEntryId, entryId), eq(ratings.targetType, "track"))),
  ]);
  const ratingOf = new Map(rated.map((r) => [r.trackId, r.rating]));

  return {
    entryId: entry.id,
    overallRating: entry.overallRating,
    album: {
      title: entry.album.title,
      artist: entry.album.artist.name,
      year: entry.album.releaseDate ? entry.album.releaseDate.slice(0, 4) : null,
      coverUrl: entry.album.coverUrl,
      totalTracks: entry.album.totalTracks,
    },
    user: entry.user,
    tracks: albumTracks.map((t) => ({ title: t.title, trackNumber: t.trackNumber, discNumber: t.discNumber, rating: ratingOf.get(t.id) ?? null, isFavourite: t.id === entry.favouriteTrackId })),
  };
}
