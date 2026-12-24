import { z } from "zod";
import type { LastfmPeriod } from "@groovelog/db";

/**
 * Minimal Last.fm client. Only reads public data (a user's top albums), so it
 * needs an API key but no OAuth. Without LASTFM_API_KEY the feature is off.
 */

const TopAlbumsSchema = z.object({
  topalbums: z.object({
    album: z.array(
      z.object({
        name: z.string(),
        playcount: z.coerce.number().default(0),
        artist: z.object({ name: z.string() }),
      }).passthrough()
    ).default([]),
  }),
});

const ErrorSchema = z.object({ error: z.number(), message: z.string() });

export type LastfmTopAlbum = { title: string; artist: string; plays: number };

export class LastfmError extends Error {
  constructor(public readonly kind: "not_found" | "unavailable", message: string) {
    super(message);
  }
}

export function isLastfmAvailable(): boolean {
  return Boolean(process.env["LASTFM_API_KEY"]);
}

export async function getTopAlbums(
  username: string,
  period: LastfmPeriod,
  limit = 40
): Promise<LastfmTopAlbum[]> {
  const key = process.env["LASTFM_API_KEY"];
  if (!key) throw new LastfmError("unavailable", "Last.fm isn’t set up on this server.");

  const params = new URLSearchParams({
    method: "user.gettopalbums",
    user: username,
    period,
    limit: String(limit),
    api_key: key,
    format: "json",
  });

  let res: Response;
  try {
    res = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`, {
      headers: { "User-Agent": "Groovelog/1.0" },
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new LastfmError("unavailable", "Couldn’t reach Last.fm. Try again in a minute.");
  }

  const json: unknown = await res.json().catch(() => null);
  const err = ErrorSchema.safeParse(json);
  if (err.success) {
    // 6 = user not found / invalid parameters
    if (err.data.error === 6) throw new LastfmError("not_found", `There’s no Last.fm user called “${username}”.`);
    throw new LastfmError("unavailable", "Last.fm didn’t answer properly. Try again in a minute.");
  }
  if (!res.ok) throw new LastfmError("unavailable", "Last.fm didn’t answer properly. Try again in a minute.");

  const parsed = TopAlbumsSchema.safeParse(json);
  if (!parsed.success) return [];
  return parsed.data.topalbums.album
    .filter((a) => a.name && a.artist.name)
    .map((a) => ({ title: a.name, artist: a.artist.name, plays: a.playcount }));
}
