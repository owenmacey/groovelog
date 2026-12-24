import { z } from "zod";

export const LASTFM_PERIODS = ["7day", "1month", "3month", "6month", "12month", "overall"] as const;
export const lastfmPeriodSchema = z.enum(LASTFM_PERIODS);

// Last.fm usernames: 2–15 characters, start with a letter, then letters, digits, _ or -.
export const lastfmUsernameSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{1,14}$/, "That doesn’t look like a Last.fm username.");

// Each genre is shown with one well-known album's cover, so the tiles look like records, not buttons.
export const ONBOARDING_GENRES: ReadonlyArray<{ genre: string; album: string; artist: string }> = [
  { genre: "Indie rock", album: "Is This It", artist: "The Strokes" },
  { genre: "Hip hop", album: "To Pimp A Butterfly", artist: "Kendrick Lamar" },
  { genre: "R&B", album: "Ctrl", artist: "SZA" },
  { genre: "Pop", album: "1989", artist: "Taylor Swift" },
  { genre: "Electronic", album: "Discovery", artist: "Daft Punk" },
  { genre: "Alternative", album: "OK Computer", artist: "Radiohead" },
  { genre: "Soul", album: "What's Going On", artist: "Marvin Gaye" },
  { genre: "Jazz", album: "Kind of Blue", artist: "Miles Davis" },
  { genre: "Folk", album: "Carrie & Lowell", artist: "Sufjan Stevens" },
  { genre: "Classic rock", album: "Rumours", artist: "Fleetwood Mac" },
  { genre: "Shoegaze", album: "Loveless", artist: "my bloody valentine" },
  { genre: "Dream pop", album: "Bloom", artist: "Beach House" },
  { genre: "Punk", album: "London Calling", artist: "The Clash" },
  { genre: "Post-punk", album: "Unknown Pleasures", artist: "Joy Division" },
  { genre: "Metal", album: "Master Of Puppets", artist: "Metallica" },
  { genre: "Neo-soul", album: "Voodoo", artist: "D'Angelo" },
  { genre: "Singer-songwriter", album: "Blue", artist: "Joni Mitchell" },
  { genre: "Country", album: "Golden Hour", artist: "Kacey Musgraves" },
  { genre: "Latin", album: "Un Verano Sin Ti", artist: "Bad Bunny" },
  { genre: "Ambient", album: "Music For Airports", artist: "Brian Eno" },
  { genre: "Experimental", album: "Vespertine", artist: "Björk" },
  { genre: "Hyperpop", album: "BRAT", artist: "Charli xcx" },
  { genre: "Funk", album: "Mothership Connection", artist: "Parliament" },
  { genre: "Trap", album: "Whole Lotta Red", artist: "Playboi Carti" },
];

const genresSchema = z.array(z.string().trim().min(1).max(40)).max(12).default([]);

export const savePreferencesSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("lastfm"),
    lastfmUsername: lastfmUsernameSchema,
    lastfmPeriod: lastfmPeriodSchema,
    genres: genresSchema,
  }),
  // Artists, genres, or both. (Nothing at all is "skipped".)
  z.object({
    source: z.literal("artists"),
    artistSpotifyIds: z.array(z.string().min(1).max(64)).max(30),
    genres: genresSchema,
  }),
  z.object({ source: z.literal("skipped") }),
]);

export const savePreferencesInputSchema = savePreferencesSchema.refine(
  (v) => v.source !== "artists" || v.artistSpotifyIds.length + v.genres.length > 0,
  { message: "Pick an artist or a genre, or skip this step." }
);

export type SavePreferencesInput = z.infer<typeof savePreferencesSchema>;
