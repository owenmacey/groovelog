import {
  pgTable,
  pgEnum,
  text,
  varchar,
  integer,
  smallint,
  boolean,
  timestamp,
  date,
  jsonb,
  primaryKey,
  index,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";

// ─── Enums ────────────────────────────────────────────────────────────────────

export const albumTypeEnum = pgEnum("album_type", ["album", "single", "ep"]);
export const targetTypeEnum = pgEnum("target_type", ["track", "album"]);
export const entryStatusEnum = pgEnum("entry_status", ["draft", "published"]);
export const feedEventTypeEnum = pgEnum("feed_event_type", [
  "rated",
  "reviewed",
  "followed",
  "listed",
  "entry_published",
  "entry_updated",
]);

// ─── Feed payload types ───────────────────────────────────────────────────────

export type FollowedPayload = {
  targetUserId: string;
  targetUsername: string;
  targetDisplayName: string;
};

export type ListedPayload = {
  listId: string;
  targetType: "track" | "album";
  targetId: string;
};

export type EntryPublishedPayload = {
  entryId: string;
  albumId: string;
  albumSpotifyId?: string;
  albumTitle: string;
  artistName: string;
  coverUrl: string | null;
  overallRating: number | null;
  reviewSnippet: string | null;
  trackRatingCount: number;
  totalTrackCount?: number;
};

export type EntryUpdatedPayload = EntryPublishedPayload;

export type FeedEventPayload =
  | FollowedPayload
  | ListedPayload
  | EntryPublishedPayload;

// ─── Users ────────────────────────────────────────────────────────────────────
// Extends Better Auth's required user fields with our custom ones.

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  // Better Auth required
  name: varchar("name", { length: 100 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
  // Groovelog custom
  username: varchar("username", { length: 30 }).notNull().unique(),
  displayName: varchar("display_name", { length: 100 }).notNull(),
  avatarUrl: text("avatar_url"),
  bio: text("bio"),
  spotifyId: varchar("spotify_id", { length: 100 }).unique(),
  isDayOne: boolean("is_day_one").default(false).notNull(),
  usernameChangedAt: timestamp("username_changed_at"),
  /** Can open /reports. Only ever set by hand in the database, and tied to the account, not the username. */
  isAdmin: boolean("is_admin").default(false).notNull(),
  /** Set while someone is banned from posting. */
  bannedAt: timestamp("banned_at", { mode: "date" }),
  /** Anything on the Activity page after this is new to them. */
  activitySeenAt: timestamp("activity_seen_at", { mode: "date" }).defaultNow().notNull(),
});

// ─── Better Auth tables ───────────────────────────────────────────────────────

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { mode: "date" }).notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
});

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { mode: "date" }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
    mode: "date",
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { mode: "date" }).notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).notNull(),
});

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { mode: "date" }),
  updatedAt: timestamp("updated_at", { mode: "date" }),
});

// ─── Follows ──────────────────────────────────────────────────────────────────

export const follows = pgTable(
  "follows",
  {
    followerId: text("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followingId: text("following_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followingId] }),
    index("follows_following_id_idx").on(t.followingId),
  ]
);

// ─── Catalog ──────────────────────────────────────────────────────────────────

export const artists = pgTable("artists", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  spotifyId: varchar("spotify_id", { length: 100 }).notNull().unique(),
  mbid: varchar("mbid", { length: 100 }).unique(),
  name: varchar("name", { length: 255 }).notNull(),
  imageUrl: text("image_url"),
  genres: text("genres").array().default([]).notNull(),
  popularity: integer("popularity").default(0).notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
});

export const albums = pgTable("albums", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  spotifyId: varchar("spotify_id", { length: 100 }).notNull().unique(),
  mbid: varchar("mbid", { length: 100 }),
  title: varchar("title", { length: 500 }).notNull(),
  artistId: text("artist_id")
    .notNull()
    .references(() => artists.id, { onDelete: "cascade" }),
  releaseDate: varchar("release_date", { length: 20 }),
  coverUrl: text("cover_url"),
  totalTracks: integer("total_tracks").default(0).notNull(),
  albumType: albumTypeEnum("album_type").default("album").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
});

export const tracks = pgTable("tracks", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => createId()),
  spotifyId: varchar("spotify_id", { length: 100 }).notNull().unique(),
  mbid: varchar("mbid", { length: 100 }),
  title: varchar("title", { length: 500 }).notNull(),
  albumId: text("album_id")
    .notNull()
    .references(() => albums.id, { onDelete: "cascade" }),
  artistId: text("artist_id")
    .notNull()
    .references(() => artists.id, { onDelete: "cascade" }),
  durationMs: integer("duration_ms").default(0).notNull(),
  trackNumber: integer("track_number").default(1).notNull(),
  discNumber: integer("disc_number").default(1).notNull(),
  previewUrl: text("preview_url"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
});

// ─── Album Entries ────────────────────────────────────────────────────────────

export const albumEntries = pgTable(
  "album_entries",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    albumId: text("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    overallRating: smallint("overall_rating"),
    reviewBody: text("review_body"),
    /** The one song they picked as their favourite. Any song on the album, rated or not. */
    favouriteTrackId: text("favourite_track_id").references(() => tracks.id, { onDelete: "set null" }),
    status: entryStatusEnum("status").default("draft").notNull(),
    listenedAt: date("listened_at"),
    publishedAt: timestamp("published_at", { mode: "date" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("entries_user_album_uniq").on(t.userId, t.albumId),
    index("entries_published_idx").on(t.status, t.publishedAt),
    index("entries_user_status_idx").on(t.userId, t.status),
  ]
);

// ─── Ratings ──────────────────────────────────────────────────────────────────

export const ratings = pgTable(
  "ratings",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: targetTypeEnum("target_type").notNull(),
    targetId: text("target_id").notNull(),
    // Stored 1–10; displayed as 0.5–5.0 (divide by 2)
    rating: smallint("rating").notNull(),
    albumEntryId: text("album_entry_id").references(() => albumEntries.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("ratings_user_target_uniq").on(
      t.userId,
      t.targetType,
      t.targetId
    ),
    index("ratings_user_target_idx").on(t.userId, t.targetType, t.targetId),
    index("ratings_target_idx").on(t.targetType, t.targetId),
  ]
);

// ─── Entry Likes ──────────────────────────────────────────────────────────────

export const entryLikes = pgTable(
  "entry_likes",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entryId: text("entry_id")
      .notNull()
      .references(() => albumEntries.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.entryId] }), index("entry_likes_entry_id_idx").on(t.entryId)]
);

// ─── Comments ─────────────────────────────────────────────────────────────────

export const entryComments = pgTable(
  "entry_comments",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    entryId: text("entry_id")
      .notNull()
      .references(() => albumEntries.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: varchar("body", { length: 500 }).notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
    editedAt: timestamp("edited_at", { mode: "date" }),
    /** The comment that started the thread. Null for that comment; replies never nest further. */
    parentId: text("parent_id").references((): AnyPgColumn => entryComments.id, { onDelete: "cascade" }),
    /** Whose comment this answers, so they can be told. */
    replyToUserId: text("reply_to_user_id").references(() => users.id, { onDelete: "set null" }),
    /** Reported, and waiting for the owner to look at it. */
    hiddenAt: timestamp("hidden_at", { mode: "date" }),
    /** The owner checked it and kept it, so reports no longer hide it. An edit clears this. */
    keptAt: timestamp("kept_at", { mode: "date" }),
    /** Deleted but still needed: it has replies under it, or the owner hasn't checked the report yet. */
    deletedAt: timestamp("deleted_at", { mode: "date" }),
  },
  (t) => [
    index("entry_comments_entry_created_idx").on(t.entryId, t.createdAt),
    index("entry_comments_user_created_idx").on(t.userId, t.createdAt),
    index("entry_comments_parent_idx").on(t.parentId),
    index("entry_comments_reply_to_idx").on(t.replyToUserId),
  ]
);

export const commentReports = pgTable(
  "comment_reports",
  {
    commentId: text("comment_id")
      .notNull()
      .references(() => entryComments.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.reporterId] }), index("comment_reports_reporter_created_idx").on(t.reporterId, t.createdAt)]
);

/** One person's report of another's account. Reporting the same account again replaces the first report. */
export const userReports = pgTable(
  "user_reports",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 20 }).notNull(),
    note: varchar("note", { length: 500 }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
    /** Set once the owner has dealt with it. */
    checkedAt: timestamp("checked_at", { mode: "date" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.reporterId] }), index("user_reports_reporter_created_idx").on(t.reporterId, t.createdAt)]
);

export const commentLikes = pgTable(
  "comment_likes",
  {
    commentId: text("comment_id")
      .notNull()
      .references(() => entryComments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userId] })]
);

// ─── Feed Events ──────────────────────────────────────────────────────────────

export const feedEvents = pgTable(
  "feed_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => createId()),
    actorId: text("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: feedEventTypeEnum("type").notNull(),
    payload: jsonb("payload").$type<FeedEventPayload>().notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [
    index("feed_events_actor_created_idx").on(t.actorId, t.createdAt),
    index("feed_events_created_idx").on(t.createdAt),
  ]
);

// ─── Music preferences (onboarding) ────────────────────────────────────────────
// What a new member told us about their taste, used to build their first wall of albums.

export type MusicPreferenceSource = "artists" | "skipped";

export const userMusicPreferences = pgTable("user_music_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  source: varchar("source", { length: 20 }).$type<MusicPreferenceSource>().notNull(),
  // Left over from a Last.fm import that was removed. Always null; kept so the live table needs no migration.
  lastfmUsername: varchar("lastfm_username", { length: 64 }),
  lastfmPeriod: varchar("lastfm_period", { length: 10 }),
  artistSpotifyIds: jsonb("artist_spotify_ids").$type<string[]>().default([]).notNull(),
  genres: jsonb("genres").$type<string[]>().default([]).notNull(),
  /** Set when the member finishes or skips onboarding. */
  completedAt: timestamp("completed_at", { mode: "date" }),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull(),
});

// ─── Top tracks ───────────────────────────────────────────────────────────────
// The songs a member has chosen for their profile, in their order. Read together with `ratings`:
// a pick only shows while the song is still rated in a published entry.

export const userTopTracks = pgTable(
  "user_top_tracks",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** 0 to 4. Part of the key, so nobody can end up with more than five. */
    position: smallint("position").notNull(),
    trackId: text("track_id")
      .notNull()
      .references(() => tracks.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.position] }), uniqueIndex("user_top_tracks_user_track_uniq").on(t.userId, t.trackId)]
);

// ─── Listen later ─────────────────────────────────────────────────────────────
// Albums a member wants to hear. Private to them. Publishing an entry for one takes it off.

export const listenLater = pgTable(
  "listen_later",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    albumId: text("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.albumId] })]
);

// ─── Relations ────────────────────────────────────────────────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  followedBy: many(follows, { relationName: "following" }),
  following: many(follows, { relationName: "follower" }),
  ratings: many(ratings),
  entryLikes: many(entryLikes),
  feedEvents: many(feedEvents),
  sessions: many(sessions),
  accounts: many(accounts),
  albumEntries: many(albumEntries),
}));

export const followsRelations = relations(follows, ({ one }) => ({
  follower: one(users, {
    fields: [follows.followerId],
    references: [users.id],
    relationName: "follower",
  }),
  following: one(users, {
    fields: [follows.followingId],
    references: [users.id],
    relationName: "following",
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const artistsRelations = relations(artists, ({ many }) => ({
  albums: many(albums),
  tracks: many(tracks),
}));

export const albumsRelations = relations(albums, ({ one, many }) => ({
  artist: one(artists, { fields: [albums.artistId], references: [artists.id] }),
  tracks: many(tracks),
  entries: many(albumEntries),
}));

export const tracksRelations = relations(tracks, ({ one }) => ({
  album: one(albums, { fields: [tracks.albumId], references: [albums.id] }),
  artist: one(artists, { fields: [tracks.artistId], references: [artists.id] }),
}));

export const albumEntriesRelations = relations(albumEntries, ({ one, many }) => ({
  user: one(users, { fields: [albumEntries.userId], references: [users.id] }),
  album: one(albums, { fields: [albumEntries.albumId], references: [albums.id] }),
  favouriteTrack: one(tracks, { fields: [albumEntries.favouriteTrackId], references: [tracks.id] }),
  linkedRatings: many(ratings),
  likes: many(entryLikes),
}));

export const ratingsRelations = relations(ratings, ({ one }) => ({
  user: one(users, { fields: [ratings.userId], references: [users.id] }),
  albumEntry: one(albumEntries, {
    fields: [ratings.albumEntryId],
    references: [albumEntries.id],
  }),
}));

export const entryLikesRelations = relations(entryLikes, ({ one }) => ({
  user: one(users, { fields: [entryLikes.userId], references: [users.id] }),
  entry: one(albumEntries, {
    fields: [entryLikes.entryId],
    references: [albumEntries.id],
  }),
}));

export const entryCommentsRelations = relations(entryComments, ({ one, many }) => ({
  reports: many(commentReports),
  user: one(users, { fields: [entryComments.userId], references: [users.id] }),
  entry: one(albumEntries, { fields: [entryComments.entryId], references: [albumEntries.id] }),
}));

export const commentReportsRelations = relations(commentReports, ({ one }) => ({
  comment: one(entryComments, { fields: [commentReports.commentId], references: [entryComments.id] }),
  reporter: one(users, { fields: [commentReports.reporterId], references: [users.id] }),
}));

export const userReportsRelations = relations(userReports, ({ one }) => ({
  user: one(users, { fields: [userReports.userId], references: [users.id] }),
  reporter: one(users, { fields: [userReports.reporterId], references: [users.id] }),
}));

export const userMusicPreferencesRelations = relations(userMusicPreferences, ({ one }) => ({
  user: one(users, { fields: [userMusicPreferences.userId], references: [users.id] }),
}));

export const feedEventsRelations = relations(feedEvents, ({ one }) => ({
  actor: one(users, { fields: [feedEvents.actorId], references: [users.id] }),
}));

// ─── Inferred types ───────────────────────────────────────────────────────────

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type Account = typeof accounts.$inferSelect;
export type Artist = typeof artists.$inferSelect;
export type NewArtist = typeof artists.$inferInsert;
export type Album = typeof albums.$inferSelect;
export type NewAlbum = typeof albums.$inferInsert;
export type Track = typeof tracks.$inferSelect;
export type NewTrack = typeof tracks.$inferInsert;
export type Rating = typeof ratings.$inferSelect;
export type NewRating = typeof ratings.$inferInsert;
export type AlbumEntry = typeof albumEntries.$inferSelect;
export type NewAlbumEntry = typeof albumEntries.$inferInsert;
export type EntryLike = typeof entryLikes.$inferSelect;
export type FeedEvent = typeof feedEvents.$inferSelect;
export type NewFeedEvent = typeof feedEvents.$inferInsert;
export type UserMusicPreferences = typeof userMusicPreferences.$inferSelect;
