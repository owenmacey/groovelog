import type { Redis } from "ioredis";
import { getDb } from "@groovelog/db";
import { usesMusicBrainz } from "@groovelog/validators/discover";
import { MusicBrainzClient } from "./musicbrainz";
import { getSpotifyClient } from "./spotify";

/** Where album details come from: Spotify, or the MusicBrainz backup when NEXT_PUBLIC_MUSIC_SOURCE says so. */
export function getMusicClient(redis: Redis) {
  return usesMusicBrainz ? new MusicBrainzClient(redis, getDb()) : getSpotifyClient(redis);
}
