import { unstable_cache } from "next/cache";
import { ONBOARDING_GENRES } from "@groovelog/validators";
import { getSpotifyToken } from "@/lib/landing";

/**
 * Data for the welcome flow's first two steps, resolved from Spotify by name and
 * cached for a day. Hand-picked, not ranked: these are well-known artists people
 * can tap without having to think of a name, not a claim about what's popular here.
 */

export type ArtistTile = { spotifyId: string; name: string; imageUrl: string };
export type GenreTile = { genre: string; coverUrl: string | null; example: string };

// Mixed across genres and eras so the wall doesn't read as one scene.
const POPULAR_ARTISTS = [
  "Frank Ocean", "Radiohead", "Taylor Swift", "Kendrick Lamar", "Fleetwood Mac", "SZA", "Tyler, The Creator", "Lana Del Rey",
  "The Beatles", "Beyoncé", "Mitski", "Daft Punk", "Charli xcx", "Arctic Monkeys", "Kanye West", "Björk",
  "Phoebe Bridgers", "The Weeknd", "Tame Impala", "Billie Eilish", "Mac Miller", "Pink Floyd", "Sabrina Carpenter", "Bon Iver",
  "Fiona Apple", "Travis Scott", "David Bowie", "Chappell Roan", "Sufjan Stevens", "Bad Bunny", "Lorde", "Amy Winehouse",
  "The Strokes", "Clairo", "Childish Gambino", "Kate Bush", "MF DOOM", "Olivia Rodrigo", "Beach House", "Steve Lacy",
  "Prince", "Japanese Breakfast", "Playboi Carti", "Joni Mitchell", "Vampire Weekend", "Rosalía", "Outkast", "Big Thief",
];


type SpImage = { url: string; width: number | null };

function midImage(images: SpImage[]): string | null {
  const sorted = [...images].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (sorted.find((im) => (im.width ?? 0) >= 300) ?? sorted[sorted.length - 1])?.url ?? null;
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    })
  );
  return out;
}

async function spotifySearch<T>(token: string, q: string, type: "artist" | "album"): Promise<T[]> {
  try {
    const res = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=${type}&limit=10`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as Record<string, { items: T[] } | undefined>;
    return json[`${type}s`]?.items ?? [];
  } catch {
    return [];
  }
}

export const getPopularArtists = unstable_cache(
  async (): Promise<ArtistTile[]> => {
    const token = await getSpotifyToken();
    if (!token) return [];
    const found = await mapLimit(POPULAR_ARTISTS, 6, async (name) => {
      // A plain-name search ranks the real artist first; the `artist:` filter surfaces same-name lookalike profiles.
      const items = await spotifySearch<{ id: string; name: string; images: SpImage[] }>(token, name, "artist");
      const match = items.find((a) => norm(a.name) === norm(name) && a.images.length > 0);
      const imageUrl = match ? midImage(match.images) : null;
      if (!match || !imageUrl) {
        console.warn("[onboarding] no Spotify artist match for", name);
        return null;
      }
      return { spotifyId: match.id, name: match.name, imageUrl };
    });
    return found.filter((a): a is ArtistTile => a !== null);
  },
  ["onboarding-popular-artists-v2"],
  { revalidate: 60 * 60 * 24 }
);

export const getGenreTiles = unstable_cache(
  async (): Promise<GenreTile[]> => {
    const token = await getSpotifyToken();
    return mapLimit([...ONBOARDING_GENRES], 6, async ({ genre, album, artist }) => {
      if (!token) return { genre, coverUrl: null, example: `${album}, ${artist}` };
      const items = await spotifySearch<{ name: string; artists: Array<{ name: string }>; images: SpImage[] }>(
        token,
        `album:${album} artist:${artist}`.replace(/['’]/g, ""),
        "album"
      );
      const match =
        items.find((a) => norm(a.name) === norm(album) && a.artists.some((ar) => norm(ar.name) === norm(artist))) ??
        items.find((a) => norm(a.name).startsWith(norm(album)) && a.artists.some((ar) => norm(ar.name) === norm(artist)));
      return { genre, coverUrl: match ? midImage(match.images) : null, example: `${album}, ${artist}` };
    });
  },
  ["onboarding-genre-tiles-v2"],
  { revalidate: 60 * 60 * 24 }
);
