import { z } from "zod";

export const getOrCreateDraftSchema = z.object({
  albumSpotifyId: z.string().min(1),
});

export const updateDraftSchema = z.object({
  entryId: z.string().min(1),
  overallRating: z.number().int().min(1).max(10).nullable().optional(),
  reviewBody: z.string().max(2000).nullable().optional(),
  listenedAt: z.string().date().nullable().optional(),
  /** Null clears it. */
  favouriteTrackSpotifyId: z.string().min(1).nullable().optional(),
});

export const rateTrackSchema = z.object({
  entryId: z.string().min(1),
  trackSpotifyId: z.string().min(1),
  rating: z.number().int().min(0).max(10), // 0 = delete
});

const entryIdSchema = z.object({ entryId: z.string().min(1) });

export const publishEntrySchema = entryIdSchema;
export const unpublishEntrySchema = entryIdSchema;
export const deleteEntrySchema = entryIdSchema;
export const getEntrySchema = entryIdSchema;

export const getEntryByUserAndAlbumSchema = z.object({
  username: z.string().min(1),
  albumSpotifyId: z.string().min(1),
});

export const listUserEntriesSchema = z.object({
  username: z.string().min(1),
  /** How many entries to skip. */
  cursor: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const getMyAlbumEntrySchema = z.object({ albumSpotifyId: z.string().min(1) });

export const listAlbumEntriesSchema = z.object({
  albumSpotifyId: z.string().min(1),
  /** How many entries to skip. */
  cursor: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(50).default(5),
});

export const listTrackRatingsSchema = z.object({
  trackSpotifyId: z.string().min(1),
  /** How many ratings to skip. */
  cursor: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(50).default(10),
});

export const getTopRatedSchema = z.object({ username: z.string().min(1) });

export const TOP_TRACKS_MAX = 5;

/** The whole list, in order. Empty goes back to showing the highest rated. */
export const setTopTracksSchema = z.object({
  trackIds: z
    .array(z.string().min(1).max(64))
    .max(TOP_TRACKS_MAX)
    .refine((ids) => new Set(ids).size === ids.length, "Each song can only be picked once"),
});

export const likeEntrySchema = z.object({ entryId: z.string().min(1) });
