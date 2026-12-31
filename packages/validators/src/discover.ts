import data from "./discover-data.json";

export interface WallAlbum {
  spotifyId: string;
  title: string;
  artist: string;
  coverUrl: string;
  year: string | null;
}

/**
 * Hand-picked, well-known albums for the Browse page, sorted into genres. Not a ranking, and not a
 * claim about what's popular on Groovelog. Stored with their covers rather than fetched, so the wall
 * is instant and never comes back half empty. Import from "@groovelog/validators/discover", so the list
 * stays out of pages that don't use it.
 *
 * discover-data.json holds albums as [Spotify id, title, artist, cover, year, MusicBrainz id], genres as
 * [name, album ids] with the best known first, and artists as [Spotify id, name, photo].
 */

const IMAGE = "https://i.scdn.co/image/";

// Next puts the value in at build time. Declared here because this package has no Node types.
declare const process: { env: Record<string, string | undefined> };

/** The one switch for the backup: album details, covers and search come from MusicBrainz instead of Spotify. */
export const usesMusicBrainz = process.env.NEXT_PUBLIC_MUSIC_SOURCE === "musicbrainz";

/** MusicBrainz's id for each hand-picked album, by Spotify id. */
export const MUSICBRAINZ_IDS = new Map((data.albums as string[][]).flatMap((a) => (a[5] ? [[a[0]!, a[5]] as const] : [])));

const cover = (image: string, mbid: string | undefined) =>
  usesMusicBrainz && mbid ? `https://coverartarchive.org/release-group/${mbid}/front-250` : IMAGE + image;

const byId = new Map<string, WallAlbum>(
  (data.albums as string[][]).map(([id, title, artist, image, year, mbid]) => [
    id!,
    { spotifyId: id!, title: title!, artist: artist!, coverUrl: cover(image!, mbid), year: year! },
  ])
);
const genres = new Map(
  (data.genres as [string, string[]][]).map(([name, ids]) => [name, ids.map((id) => byId.get(id)!)] as const)
);

export const GENRES = Array.from(genres.keys());

export const WELL_KNOWN_ARTISTS = (data.artists as string[][]).map(([id, name, photo]) => ({
  spotifyId: id!,
  name: name!,
  imageUrl: IMAGE + photo!,
}));

/** One album from each genre in turn, so the first screen has something for everyone. */
const wellKnown: WallAlbum[] = (() => {
  const out = new Set<WallAlbum>();
  const longest = Math.max(...Array.from(genres.values(), (g) => g.length));
  for (let i = 0; i < longest; i++) for (const albums of Array.from(genres.values())) if (albums[i]) out.add(albums[i]!);
  return Array.from(out);
})();

/** The albums for one genre, or a mix of all of them. */
export function discoverAlbums(genre: string | null): WallAlbum[] {
  return (genre && genres.get(genre)) || wellKnown;
}

// Built this way because the web app's TypeScript target rejects the "u" flag on a literal.
const NOT_LETTERS = new RegExp("[^\\p{L}\\p{N}]+", "gu");
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(NOT_LETTERS, " ")
    .trim();

/** Albums by an artist, matched on name. */
export function discoverByArtist(name: string): WallAlbum[] {
  const wanted = plain(name);
  return Array.from(byId.values()).filter((a) => plain(a.artist) === wanted);
}

/** Albums and artists whose title or name contains every word typed. */
export function searchDiscover(query: string) {
  const words = plain(query).split(" ").filter(Boolean);
  if (words.length === 0) return { albums: [], artists: [] };
  const has = (text: string) => {
    const t = plain(text);
    return words.every((w) => t.includes(w));
  };
  return {
    albums: Array.from(byId.values()).filter((a) => has(`${a.title} ${a.artist}`)),
    artists: WELL_KNOWN_ARTISTS.filter((a) => has(a.name)),
  };
}

/** The same seed always gives the same order, so going back to a shuffled wall finds it unchanged. */
export function shuffled<T>(items: T[], seed: number): T[] {
  if (seed === 0) return items;
  const out = [...items];
  let state = seed * 2654435761;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [out[i], out[k]] = [out[k]!, out[i]!];
  }
  return out;
}
