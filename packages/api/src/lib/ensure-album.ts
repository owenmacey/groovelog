import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { albums } from "@groovelog/db";
import { upsertAlbum, upsertArtist, upsertTrack } from "../routers/catalog";
import type { Context } from "../trpc";
import { getMusicClient } from "./music-source";
import type { SpotifyTrackSimple } from "./spotify";

/** Makes sure an album and its songs are in our database, and gives back our id for it. */
export async function ensureAlbum(ctx: Pick<Context, "db" | "redis">, albumSpotifyId: string): Promise<string> {
  // Ensure album + tracks are in the DB. Skip Spotify if already fully loaded.
  const existingAlbum = await ctx.db.query.albums.findFirst({
    where: eq(albums.spotifyId, albumSpotifyId),
    with: { tracks: true, artist: true },
  });

  let albumId: string;

  if (!existingAlbum || existingAlbum.tracks.length === 0) {
    const spotify = getMusicClient(ctx.redis);
    const spotifyAlbum = await spotify.getAlbum(albumSpotifyId);

    const primaryArtist = spotifyAlbum.artists[0];
    if (!primaryArtist) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Album has no artist" });
    }

    const artist = await upsertArtist(ctx, {
      ...primaryArtist,
      genres: spotifyAlbum.genres,
      popularity: spotifyAlbum.popularity,
    });
    const album = await upsertAlbum(ctx, spotifyAlbum, artist.id);
    albumId = album.id;

    const trackItems = (spotifyAlbum.tracks?.items ?? []).filter(
      (t): t is SpotifyTrackSimple => t !== null
    );
    for (const spotifyTrack of trackItems) {
      const trackArtist = spotifyTrack.artists[0] ?? primaryArtist;
      const trackArtistId =
        trackArtist.id === primaryArtist.id
          ? artist.id
          : (await upsertArtist(ctx, trackArtist)).id;
      await upsertTrack(ctx, spotifyTrack, albumId, trackArtistId);
    }
  } else {
    albumId = existingAlbum.id;
  }
  return albumId;
}
