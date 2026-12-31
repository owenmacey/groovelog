import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import {
  albumEntries,
  albums,
  artists,
  entryLikes,
  feedEvents,
  ratings,
  tracks,
  users,
  userTopTracks,
} from "@groovelog/db";
import type { DB, EntryPublishedPayload } from "@groovelog/db";
import {
  deleteEntrySchema,
  getEntryByUserAndAlbumSchema,
  getEntrySchema,
  getTopRatedSchema,
  getOrCreateDraftSchema,
  getMyAlbumEntrySchema,
  likeEntrySchema,
  listAlbumEntriesSchema,
  listTrackRatingsSchema,
  listUserEntriesSchema,
  publishEntrySchema,
  rateTrackSchema,
  setTopTracksSchema,
  TOP_TRACKS_MAX,
  unpublishEntrySchema,
  updateDraftSchema,
} from "@groovelog/validators";
import { protectedProcedure, publicProcedure, router, postingProcedure } from "../trpc";
import { getMusicClient } from "../lib/music-source";
import { upsertAlbum, upsertArtist, upsertTrack } from "./catalog";
import type { SpotifyTrackSimple } from "../lib/spotify";
import { publicUserColumns } from "../lib/public-user";
import { usernameIs } from "../lib/username";
import { checkContent } from "../lib/moderation";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Every song a member has rated in a published entry. */
const ratedTracksOf = (userId: string) =>
  and(eq(albumEntries.userId, userId), eq(albumEntries.status, "published"), eq(ratings.targetType, "track"));

/** Those songs with what a list needs to show them, and where each sits in the member's top five, if it does. */
function selectRatedTracks(db: DB, userId: string) {
  return db
    .select({
      id: tracks.id,
      title: tracks.title,
      entryId: albumEntries.id,
      rating: ratings.rating,
      albumTitle: albums.title,
      artistName: artists.name,
      coverUrl: albums.coverUrl,
      pick: userTopTracks.position,
    })
    .from(ratings)
    .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
    .innerJoin(tracks, eq(tracks.id, ratings.targetId))
    .innerJoin(albums, eq(albums.id, tracks.albumId))
    .innerJoin(artists, eq(artists.id, albums.artistId))
    .leftJoin(userTopTracks, and(eq(userTopTracks.userId, userId), eq(userTopTracks.trackId, tracks.id)))
    .where(ratedTracksOf(userId));
}

async function getFullEntry(db: DB, entryId: string) {
  const entry = await db.query.albumEntries.findFirst({
    where: eq(albumEntries.id, entryId),
    with: {
      album: { with: { artist: true } },
      favouriteTrack: { columns: { id: true, spotifyId: true, title: true } },
      user: {
        columns: {
          id: true,
          username: true,
          displayName: true,
          avatarUrl: true,
          isDayOne: true,
        },
      },
    },
  });
  if (!entry) return null;

  const trackRatings = await db
    .select({
      ratingId: ratings.id,
      rating: ratings.rating,
      ratingCreatedAt: ratings.createdAt,
      trackId: tracks.id,
      trackSpotifyId: tracks.spotifyId,
      trackTitle: tracks.title,
      trackNumber: tracks.trackNumber,
      discNumber: tracks.discNumber,
      durationMs: tracks.durationMs,
      previewUrl: tracks.previewUrl,
    })
    .from(ratings)
    .innerJoin(tracks, eq(tracks.id, ratings.targetId))
    .where(
      and(
        eq(ratings.albumEntryId, entryId),
        eq(ratings.targetType, "track")
      )
    )
    .orderBy(tracks.discNumber, tracks.trackNumber);

  return {
    ...entry,
    trackRatings: trackRatings.map((r) => ({
      id: r.ratingId,
      rating: r.rating,
      createdAt: r.ratingCreatedAt,
      track: {
        id: r.trackId,
        spotifyId: r.trackSpotifyId,
        title: r.trackTitle,
        trackNumber: r.trackNumber,
        discNumber: r.discNumber,
        durationMs: r.durationMs,
        previewUrl: r.previewUrl,
      },
    })),
  };
}

async function assertOwner(
  db: DB,
  entryId: string,
  userId: string
): Promise<typeof albumEntries.$inferSelect> {
  const entry = await db.query.albumEntries.findFirst({
    where: eq(albumEntries.id, entryId),
  });
  if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found" });
  if (entry.userId !== userId) throw new TRPCError({ code: "FORBIDDEN" });
  return entry;
}

async function deleteFeedEvent(db: DB, actorId: string, entryId: string) {
  await db.delete(feedEvents).where(
    and(
      eq(feedEvents.actorId, actorId),
      sql`${feedEvents.payload}->>'entryId' = ${entryId}`
    )
  );
}

// ─── Router ───────────────────────────────────────────────────────────────────

export const entryRouter = router({
  /**
   * Returns the user's existing entry for an album (draft or published),
   * or creates a new draft. Always ensures the album is in the catalog first.
   */
  getOrCreateDraft: postingProcedure
    .input(getOrCreateDraftSchema)
    .mutation(async ({ input, ctx }) => {
      // Ensure album + tracks are in the DB. Skip Spotify if already fully loaded.
      const existingAlbum = await ctx.db.query.albums.findFirst({
        where: eq(albums.spotifyId, input.albumSpotifyId),
        with: { tracks: true, artist: true },
      });

      let albumId: string;

      if (!existingAlbum || existingAlbum.tracks.length === 0) {
        const spotify = getMusicClient(ctx.redis);
        const spotifyAlbum = await spotify.getAlbum(input.albumSpotifyId);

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

      const existing = await ctx.db.query.albumEntries.findFirst({
        where: and(
          eq(albumEntries.userId, ctx.user.id),
          eq(albumEntries.albumId, albumId)
        ),
        columns: { id: true },
      });

      let entryId: string;
      if (existing) {
        entryId = existing.id;
      } else {
        const [created] = await ctx.db
          .insert(albumEntries)
          .values({ userId: ctx.user.id, albumId, status: "draft" })
          // Two requests at once (a double click) can both get here; the second uses the first's entry.
          .onConflictDoNothing({ target: [albumEntries.userId, albumEntries.albumId] })
          .returning({ id: albumEntries.id });
        const draft =
          created ??
          (await ctx.db.query.albumEntries.findFirst({
            where: and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.albumId, albumId)),
            columns: { id: true },
          }));
        if (!draft) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        entryId = draft.id;
      }

      // Songs used to be ratable without logging their album. Fold any such ratings into this
      // entry, so they show up here already filled in.
      await ctx.db
        .update(ratings)
        .set({ albumEntryId: entryId })
        .where(
          and(
            eq(ratings.userId, ctx.user.id),
            eq(ratings.targetType, "track"),
            isNull(ratings.albumEntryId),
            inArray(ratings.targetId, ctx.db.select({ id: tracks.id }).from(tracks).where(eq(tracks.albumId, albumId)))
          )
        );

      const full = await getFullEntry(ctx.db, entryId);
      if (!full) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return full;
    }),

  /** Auto-save endpoint. Updates text/rating/date fields on a draft or published entry. */
  updateDraft: postingProcedure
    .input(updateDraftSchema)
    .mutation(async ({ input, ctx }) => {
      const entry = await assertOwner(ctx.db, input.entryId, ctx.user.id);

      // Published entries always keep an album rating. (A few old ones never had one; those can still be edited.)
      if (entry.status === "published" && entry.overallRating !== null && input.overallRating === null) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "A published entry needs an album rating",
        });
      }

      if (input.reviewBody != null && !checkContent(input.reviewBody)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Your review contains inappropriate content",
        });
      }

      const updateData: Partial<typeof albumEntries.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (input.overallRating !== undefined)
        updateData.overallRating = input.overallRating;
      if (input.reviewBody !== undefined)
        updateData.reviewBody = input.reviewBody;
      if (input.listenedAt !== undefined)
        updateData.listenedAt = input.listenedAt;
      if (input.favouriteTrackSpotifyId === null) {
        updateData.favouriteTrackId = null;
      } else if (input.favouriteTrackSpotifyId !== undefined) {
        const favourite = await ctx.db.query.tracks.findFirst({
          where: and(eq(tracks.spotifyId, input.favouriteTrackSpotifyId), eq(tracks.albumId, entry.albumId)),
          columns: { id: true },
        });
        if (!favourite) throw new TRPCError({ code: "BAD_REQUEST", message: "That song isn’t on this album" });
        updateData.favouriteTrackId = favourite.id;
      }

      await ctx.db
        .update(albumEntries)
        .set(updateData)
        .where(eq(albumEntries.id, input.entryId));

      const full = await getFullEntry(ctx.db, input.entryId);
      if (!full) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return full;
    }),

  /** Upserts a track rating linked to this entry. rating=0 deletes it. */
  rateTrack: postingProcedure
    .input(rateTrackSchema)
    .mutation(async ({ input, ctx }) => {
      const entry = await assertOwner(ctx.db, input.entryId, ctx.user.id);

      const track = await ctx.db.query.tracks.findFirst({
        where: eq(tracks.spotifyId, input.trackSpotifyId),
      });
      if (!track) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Track not found" });
      }
      if (track.albumId !== entry.albumId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Track does not belong to this album",
        });
      }

      if (input.rating === 0) {
        await ctx.db
          .delete(ratings)
          .where(
            and(
              eq(ratings.userId, ctx.user.id),
              eq(ratings.targetType, "track"),
              eq(ratings.targetId, track.id)
            )
          );
      } else {
        await ctx.db
          .insert(ratings)
          .values({
            userId: ctx.user.id,
            targetType: "track",
            targetId: track.id,
            rating: input.rating,
            albumEntryId: input.entryId,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [ratings.userId, ratings.targetType, ratings.targetId],
            set: {
              rating: input.rating,
              albumEntryId: input.entryId,
              updatedAt: new Date(),
            },
          });
      }

      // Drafts are listed by when they were last worked on, and rating a track is work.
      await ctx.db
        .update(albumEntries)
        .set({ updatedAt: new Date() })
        .where(and(eq(albumEntries.id, input.entryId), eq(albumEntries.status, "draft")));

      const full = await getFullEntry(ctx.db, input.entryId);
      if (!full) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return full;
    }),

  /** Publishes an entry. Emits entry_published or entry_updated feed event. */
  publish: postingProcedure
    .input(publishEntrySchema)
    .mutation(async ({ input, ctx }) => {
      const entry = await assertOwner(ctx.db, input.entryId, ctx.user.id);

      // Count linked track ratings
      const [trackCountRow] = await ctx.db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(ratings)
        .where(
          and(
            eq(ratings.albumEntryId, input.entryId),
            eq(ratings.targetType, "track")
          )
        );
      const trackRatingCount = trackCountRow?.count ?? 0;

      if (!entry.overallRating) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Give the album a rating before publishing",
        });
      }

      if (entry.reviewBody && !checkContent(entry.reviewBody)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Your review contains inappropriate content",
        });
      }

      const isFirstPublish = entry.publishedAt === null;
      await ctx.db
        .update(albumEntries)
        .set({
          status: "published",
          publishedAt: isFirstPublish ? new Date() : entry.publishedAt,
          updatedAt: new Date(),
        })
        .where(eq(albumEntries.id, input.entryId));

      // Feed event — non-blocking
      try {
        const [albumRow, [existingEvent]] = await Promise.all([
          ctx.db.query.albums.findFirst({
            where: eq(albums.id, entry.albumId),
            with: { artist: true },
          }),
          ctx.db
            .select({ id: feedEvents.id })
            .from(feedEvents)
            .where(
              and(
                eq(feedEvents.actorId, ctx.user.id),
                sql`${feedEvents.payload}->>'entryId' = ${input.entryId}`
              )
            )
            .limit(1),
        ]);

        if (albumRow) {
          const payload: EntryPublishedPayload = {
            entryId: input.entryId,
            albumId: entry.albumId,
            albumSpotifyId: albumRow.spotifyId,
            albumTitle: albumRow.title,
            artistName: albumRow.artist.name,
            coverUrl: albumRow.coverUrl,
            overallRating: entry.overallRating,
            reviewSnippet: entry.reviewBody ? entry.reviewBody.slice(0, 200) : null,
            trackRatingCount,
            totalTrackCount: albumRow.totalTracks,
          };

          if (existingEvent) {
            await ctx.db
              .update(feedEvents)
              .set({ type: "entry_updated", payload, createdAt: new Date() })
              .where(eq(feedEvents.id, existingEvent.id));
          } else {
            await ctx.db.insert(feedEvents).values({
              actorId: ctx.user.id,
              type: "entry_published",
              payload,
            });
          }
        }
      } catch (e) {
        console.error("[entry.publish] feedEvent failed (entry still published):", e);
      }

      const full = await getFullEntry(ctx.db, input.entryId);
      if (!full) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return full;
    }),

  /** Sets a published entry back to draft and removes its feed event. */
  unpublish: protectedProcedure
    .input(unpublishEntrySchema)
    .mutation(async ({ input, ctx }) => {
      await assertOwner(ctx.db, input.entryId, ctx.user.id);

      await ctx.db
        .update(albumEntries)
        .set({ status: "draft", updatedAt: new Date() })
        .where(eq(albumEntries.id, input.entryId));

      await deleteFeedEvent(ctx.db, ctx.user.id, input.entryId);

      const full = await getFullEntry(ctx.db, input.entryId);
      if (!full) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return full;
    }),

  /** Permanently deletes an entry, its linked track ratings, and its feed event. */
  delete: protectedProcedure
    .input(deleteEntrySchema)
    .mutation(async ({ input, ctx }) => {
      await assertOwner(ctx.db, input.entryId, ctx.user.id);

      await Promise.all([
        ctx.db.delete(ratings).where(eq(ratings.albumEntryId, input.entryId)),
        deleteFeedEvent(ctx.db, ctx.user.id, input.entryId),
      ]);

      await ctx.db
        .delete(albumEntries)
        .where(eq(albumEntries.id, input.entryId));

      return { success: true };
    }),

  /** Returns a full entry with like data. Drafts are only visible to their author. */
  getEntry: publicProcedure
    .input(getEntrySchema)
    .query(async ({ input, ctx }) => {
      const entry = await getFullEntry(ctx.db, input.entryId);
      if (!entry) throw new TRPCError({ code: "NOT_FOUND" });

      const viewerId = ctx.session?.user?.id ?? null;
      if (entry.status === "draft" && entry.userId !== viewerId) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }

      const [likeCountRow] = await ctx.db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(entryLikes)
        .where(eq(entryLikes.entryId, input.entryId));

      const likeCount = likeCountRow?.count ?? 0;

      let isLiked = false;
      if (viewerId) {
        const liked = await ctx.db.query.entryLikes.findFirst({
          where: and(
            eq(entryLikes.userId, viewerId),
            eq(entryLikes.entryId, input.entryId)
          ),
          columns: { userId: true },
        });
        isLiked = !!liked;
      }

      // The whole tracklist, so the page can show what wasn't rated too.
      const albumTracks = await ctx.db.query.tracks.findMany({
        where: eq(tracks.albumId, entry.albumId),
        columns: { id: true, spotifyId: true, title: true, trackNumber: true, discNumber: true, durationMs: true },
        orderBy: [asc(tracks.discNumber), asc(tracks.trackNumber)],
      });
      const ratingByTrack = new Map(entry.trackRatings.map((r) => [r.track.id, r.rating]));
      const picks = await ctx.db.query.userTopTracks.findMany({
        where: eq(userTopTracks.userId, entry.userId),
        columns: { trackId: true },
      });
      const picked = new Set(entry.status === "published" ? picks.map((p) => p.trackId) : []);

      return {
        ...entry,
        tracks: albumTracks.map((t) => {
          const rating = ratingByTrack.get(t.id) ?? null;
          return { ...t, rating, inTopFive: rating !== null && picked.has(t.id) };
        }),
        likeCount,
        isLiked,
      };
    }),

  /** Returns a user's published entry for a specific album, or null. */
  getEntryByUserAndAlbum: publicProcedure
    .input(getEntryByUserAndAlbumSchema)
    .query(async ({ input, ctx }) => {
      const [user, album] = await Promise.all([
        ctx.db.query.users.findFirst({
          where: usernameIs(input.username),
          columns: { id: true },
        }),
        ctx.db.query.albums.findFirst({
          where: eq(albums.spotifyId, input.albumSpotifyId),
          columns: { id: true },
        }),
      ]);
      if (!user) return null;
      if (!album) return null;

      const entry = await ctx.db.query.albumEntries.findFirst({
        where: and(
          eq(albumEntries.userId, user.id),
          eq(albumEntries.albumId, album.id),
          eq(albumEntries.status, "published")
        ),
        columns: { id: true },
      });
      if (!entry) return null;

      return getFullEntry(ctx.db, entry.id);
    }),

  /** The viewer's own entry for an album, draft or published, or null. */
  getMyAlbumEntry: protectedProcedure
    .input(getMyAlbumEntrySchema)
    .query(async ({ input, ctx }) => {
      const album = await ctx.db.query.albums.findFirst({
        where: eq(albums.spotifyId, input.albumSpotifyId),
        columns: { id: true },
      });
      if (!album) return null;
      const entry = await ctx.db.query.albumEntries.findFirst({
        where: and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.albumId, album.id)),
        columns: { id: true, status: true, overallRating: true },
      });
      return entry ?? null;
    }),

  /** Spotify ids of every album in the viewer's log, to mark them on walls of covers. */
  listMyAlbumIds: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({ spotifyId: albums.spotifyId })
      .from(albumEntries)
      .innerJoin(albums, eq(albums.id, albumEntries.albumId))
      .where(and(eq(albumEntries.userId, ctx.user.id), eq(albumEntries.status, "published")));
    return rows.map((r) => r.spotifyId);
  }),

  /** Everyone's published entries for an album: the ones with a review first, then most liked, then newest. */
  listAlbumEntries: publicProcedure
    .input(listAlbumEntriesSchema)
    .query(async ({ input, ctx }) => {
      const album = await ctx.db.query.albums.findFirst({
        where: eq(albums.spotifyId, input.albumSpotifyId),
        columns: { id: true },
      });
      if (!album) return { items: [], nextCursor: undefined };

      const offset = input.cursor ?? 0;
      const viewerId = ctx.session?.user.id ?? null;
      // entry_likes is named by hand: inside this query Drizzle points every column object at album_entries.
      const likeCount = sql<number>`(select count(*)::int from entry_likes el where el.entry_id = ${albumEntries.id})`;
      const rows = await ctx.db.query.albumEntries.findMany({
        where: and(eq(albumEntries.albumId, album.id), eq(albumEntries.status, "published")),
        orderBy: [
          desc(sql`coalesce(${albumEntries.reviewBody}, '') <> ''`),
          desc(likeCount),
          desc(albumEntries.publishedAt),
          desc(albumEntries.id),
        ],
        limit: input.limit + 1,
        offset,
        columns: { id: true, overallRating: true, reviewBody: true, listenedAt: true, publishedAt: true },
        extras: {
          likeCount: likeCount.as("like_count"),
          commentCount: sql<number>`(select count(*)::int from entry_comments ec where ec.entry_id = ${albumEntries.id} and ec.hidden_at is null and ec.deleted_at is null)`.as("comment_count"),
          isLiked: sql<boolean>`exists (select 1 from entry_likes el where el.entry_id = ${albumEntries.id} and el.user_id = ${viewerId}::text)`.as("is_liked"),
        },
        with: { user: { columns: publicUserColumns } },
      });

      const hasMore = rows.length > input.limit;
      return {
        items: hasMore ? rows.slice(0, input.limit) : rows,
        nextCursor: hasMore ? offset + input.limit : undefined,
      };
    }),

  /** Who has rated a track, in published entries, newest first. */
  listTrackRatings: publicProcedure
    .input(listTrackRatingsSchema)
    .query(async ({ input, ctx }) => {
      const offset = input.cursor ?? 0;
      const rows = await ctx.db
        .select({
          entryId: albumEntries.id,
          rating: ratings.rating,
          user: {
            username: users.username,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
            isDayOne: users.isDayOne,
          },
        })
        .from(ratings)
        .innerJoin(tracks, eq(tracks.id, ratings.targetId))
        .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
        .innerJoin(users, eq(users.id, ratings.userId))
        .where(
          and(
            eq(ratings.targetType, "track"),
            eq(tracks.spotifyId, input.trackSpotifyId),
            eq(albumEntries.status, "published")
          )
        )
        .orderBy(desc(albumEntries.publishedAt), desc(albumEntries.id))
        .limit(input.limit + 1)
        .offset(offset);

      const hasMore = rows.length > input.limit;
      return {
        items: hasMore ? rows.slice(0, input.limit) : rows,
        nextCursor: hasMore ? offset + input.limit : undefined,
      };
    }),

  /**
   * A member's log: published entries by the day they listened, or the day they logged it when no
   * listening date was set. Each comes with its tracks in album order, for the small rating graph.
   */
  listUserEntries: publicProcedure
    .input(listUserEntriesSchema)
    .query(async ({ input, ctx }) => {
      const user = await ctx.db.query.users.findFirst({
        where: usernameIs(input.username),
        columns: { id: true },
      });
      if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });

      const offset = input.cursor ?? 0;
      const rows = await ctx.db.query.albumEntries.findMany({
        where: and(eq(albumEntries.userId, user.id), eq(albumEntries.status, "published")),
        orderBy: [
          desc(sql`coalesce(${albumEntries.listenedAt}::timestamp, ${albumEntries.publishedAt})`),
          desc(albumEntries.publishedAt),
          desc(albumEntries.id),
        ],
        limit: input.limit + 1,
        offset,
        columns: { id: true, albumId: true, overallRating: true, reviewBody: true, listenedAt: true, publishedAt: true },
        with: {
          album: {
            columns: { spotifyId: true, title: true, coverUrl: true },
            with: { artist: { columns: { name: true } } },
          },
        },
      });

      const hasMore = rows.length > input.limit;
      const page = hasMore ? rows.slice(0, input.limit) : rows;
      if (page.length === 0) return { items: [], nextCursor: undefined };

      const [trackRows, ratingRows] = await Promise.all([
        ctx.db
          .select({ id: tracks.id, title: tracks.title, albumId: tracks.albumId })
          .from(tracks)
          .where(inArray(tracks.albumId, page.map((e) => e.albumId)))
          .orderBy(asc(tracks.discNumber), asc(tracks.trackNumber)),
        ctx.db
          .select({ trackId: ratings.targetId, rating: ratings.rating })
          .from(ratings)
          .where(and(inArray(ratings.albumEntryId, page.map((e) => e.id)), eq(ratings.targetType, "track"))),
      ]);
      // One entry per album per member, so a track can only have one rating here.
      const ratingByTrack = new Map(ratingRows.map((r) => [r.trackId, r.rating]));

      return {
        items: page.map(({ albumId, reviewBody, ...entry }) => ({
          ...entry,
          reviewSnippet: reviewBody ? reviewBody.slice(0, 280) : null,
          tracks: trackRows
            .filter((t) => t.albumId === albumId)
            .map((t) => ({ id: t.id, title: t.title, rating: ratingByTrack.get(t.id) ?? null })),
        })),
        nextCursor: hasMore ? offset + input.limit : undefined,
      };
    }),

  /** What a member rates highest, and how their track ratings spread. Published entries only. */
  getTopRated: publicProcedure
    .input(getTopRatedSchema)
    .query(async ({ input, ctx }) => {
      const user = await ctx.db.query.users.findFirst({
        where: usernameIs(input.username),
        columns: { id: true },
      });
      if (!user) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });

      const [topAlbums, rankedTracks, spread] = await Promise.all([
        ctx.db.query.albumEntries.findMany({
          where: and(
            eq(albumEntries.userId, user.id),
            eq(albumEntries.status, "published"),
            isNotNull(albumEntries.overallRating)
          ),
          orderBy: [desc(albumEntries.overallRating), desc(albumEntries.publishedAt)],
          limit: 5,
          columns: { id: true, overallRating: true },
          with: {
            album: { columns: { title: true, coverUrl: true }, with: { artist: { columns: { name: true } } } },
          },
        }),

        // Their own picks first, in their order, then the highest rated to fill any gaps.
        // Among equal ratings, take one track from each album before a second from any,
        // so one album full of 5s doesn't fill the whole list.
        selectRatedTracks(ctx.db, user.id)
          .orderBy(
            sql`${userTopTracks.position} asc nulls last`,
            desc(ratings.rating),
            sql`row_number() over (partition by ${albums.id}, ${ratings.rating} order by ${tracks.discNumber}, ${tracks.trackNumber})`,
            desc(albumEntries.publishedAt)
          )
          .limit(TOP_TRACKS_MAX),

        ctx.db
          .select({ rating: ratings.rating, count: sql<number>`COUNT(*)::int` })
          .from(ratings)
          .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
          .where(ratedTracksOf(user.id))
          .groupBy(ratings.rating),
      ]);

      const countByRating = new Map(spread.map((r) => [r.rating, r.count]));
      return {
        topAlbums,
        topTracks: rankedTracks,
        /** Track ratings given at each half star, 0.5 up to 5. */
        spread: Array.from({ length: 10 }, (_, i) => countByRating.get(i + 1) ?? 0),
      };
    }),

  /** Every song the member could put in their top five: current picks first, then highest rated. */
  getTopTrackChoices: protectedProcedure.query(({ ctx }) =>
    selectRatedTracks(ctx.db, ctx.user.id).orderBy(
      sql`${userTopTracks.position} asc nulls last`,
      desc(ratings.rating),
      asc(artists.name),
      asc(albums.title),
      asc(tracks.discNumber),
      asc(tracks.trackNumber)
    )
  ),

  /** Replaces the member's top five. Only songs they've rated in a published entry count. */
  setTopTracks: postingProcedure.input(setTopTracksSchema).mutation(async ({ input: { trackIds }, ctx }) => {
    const userId = ctx.user.id;
    if (trackIds.length > 0) {
      const rated = await ctx.db
        .select({ id: ratings.targetId })
        .from(ratings)
        .innerJoin(albumEntries, eq(albumEntries.id, ratings.albumEntryId))
        .where(and(ratedTracksOf(userId), inArray(ratings.targetId, trackIds)));
      if (rated.length !== trackIds.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "You can only pick songs you’ve rated. Reload the page and try again." });
      }
    }
    await ctx.db.transaction(async (tx) => {
      // Held, so two saves at once can't mix their lists.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
      await tx.delete(userTopTracks).where(eq(userTopTracks.userId, userId));
      if (trackIds.length > 0) {
        await tx.insert(userTopTracks).values(trackIds.map((trackId, position) => ({ userId, trackId, position })));
      }
    });
    return { count: trackIds.length };
  }),

  /** Returns the current user's draft entries. */
  listDrafts: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.query.albumEntries.findMany({
      where: and(
        eq(albumEntries.userId, ctx.user.id),
        eq(albumEntries.status, "draft")
      ),
      orderBy: [desc(albumEntries.updatedAt)],
      with: {
        album: { with: { artist: true } },
      },
      extras: {
        tracksRated: sql<number>`(select count(*)::int from ratings r where r.album_entry_id = ${albumEntries.id} and r.target_type = 'track')`.as("tracks_rated"),
      },
    });
  }),

  /** Top 3 published entries by like count, for the landing page. */
  getFeaturedEntries: publicProcedure
    .query(async ({ ctx }) => {
      const rows = await ctx.db
        .select({
          entryId: albumEntries.id,
          likeCount: sql<number>`COUNT(${entryLikes.entryId})::int`,
        })
        .from(albumEntries)
        .innerJoin(entryLikes, eq(entryLikes.entryId, albumEntries.id))
        .where(eq(albumEntries.status, "published"))
        .groupBy(albumEntries.id)
        .orderBy(desc(sql<number>`COUNT(${entryLikes.entryId})`))
        .limit(3);

      const results = await Promise.all(
        rows.map(async ({ entryId, likeCount }) => {
          const entry = await ctx.db.query.albumEntries.findFirst({
            where: eq(albumEntries.id, entryId),
            with: {
              album: { with: { artist: true } },
              user: {
                columns: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true,
                  isDayOne: true,
                },
              },
            },
          });
          return entry ? { ...entry, likeCount } : null;
        })
      );

      return results.filter((r): r is NonNullable<typeof r> => r !== null);
    }),

  /** Toggles a like on a published entry. Returns the new liked state. */
  like: postingProcedure
    .input(likeEntrySchema)
    .mutation(async ({ input, ctx }) => {
      const entry = await ctx.db.query.albumEntries.findFirst({
        where: and(
          eq(albumEntries.id, input.entryId),
          eq(albumEntries.status, "published")
        ),
        columns: { id: true },
      });
      if (!entry) throw new TRPCError({ code: "NOT_FOUND", message: "Entry not found" });

      const existing = await ctx.db.query.entryLikes.findFirst({
        where: and(
          eq(entryLikes.userId, ctx.user.id),
          eq(entryLikes.entryId, input.entryId)
        ),
        columns: { userId: true },
      });

      if (existing) {
        await ctx.db
          .delete(entryLikes)
          .where(
            and(
              eq(entryLikes.userId, ctx.user.id),
              eq(entryLikes.entryId, input.entryId)
            )
          );
        return { liked: false };
      } else {
        await ctx.db.insert(entryLikes).values({
          userId: ctx.user.id,
          entryId: input.entryId,
        });
        return { liked: true };
      }
    }),
});
