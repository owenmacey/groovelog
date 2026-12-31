import type { Redis } from "ioredis";
import { eq, inArray } from "drizzle-orm";
import { albums, artists, tracks } from "@groovelog/db";
import type { DB } from "@groovelog/db";
import { MUSICBRAINZ_IDS } from "@groovelog/validators/discover";
import type {
  SpotifyAlbumFull,
  SpotifyAlbumSimple,
  SpotifyArtistFull,
  SpotifyClient,
  SpotifySearchResponse,
  SpotifyTrackFull,
  SpotifyTrackSimple,
} from "./spotify";

/**
 * The backup for Spotify: the same questions, answered by MusicBrainz (album details), the Cover Art
 * Archive (covers) and ListenBrainz (how many people play an album, for ordering). Off unless
 * NEXT_PUBLIC_MUSIC_SOURCE is "musicbrainz"; see music-source.ts.
 *
 * Answers come back in Spotify's shape so nothing else has to change. An album we already know keeps
 * the id it has, so its address, ratings and reviews carry on working. New ones use MusicBrainz's id.
 * An album here is a MusicBrainz "release group" (every pressing of it), and its songs come from one release.
 */

// ─── Asking MusicBrainz ───────────────────────────────────────────────────────

const API = "https://musicbrainz.org/ws/2";
/** They ask every app to say who it is and where to reach it. */
export const USER_AGENT = "Groovelog/1.0 ( https://www.groovelog.live )";
/** One request a second is their limit; go over it and they refuse all of them. */
const GAP_MS = 1100;
const TRIES = 5;

export class MusicBrainzError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type Ask = <T>(path: string) => Promise<T | null>;

/** Asks MusicBrainz, one request at a time through `turn`. Null means they have nothing at that address. */
export function asker(turn: () => Promise<void>, tries = TRIES): Ask {
  return async <T>(path: string) => {
    for (let i = 0; i < tries; i++) {
      await turn();
      const res = await fetch(API + path, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      if (res?.ok) return (await res.json()) as T;
      if (res?.status === 404) return null;
      // 503 is also what they say when they're busy with everyone else, which is often.
      if (res && res.status !== 503 && res.status !== 429) throw new MusicBrainzError(`MusicBrainz said ${res.status}`);
    }
    throw new MusicBrainzError("MusicBrainz is busy");
  };
}

/** Every copy of the site shares the one-a-second limit, so they take turns through Redis. */
const sharedTurn = (redis: Redis) => async () => {
  for (let i = 0; i < 40; i++) {
    const mine = await redis.set("musicbrainz:turn", "1", "PX", GAP_MS, "NX").catch(() => "OK");
    if (mine) return;
    await sleep(150);
  }
  throw new MusicBrainzError("Too many people waiting for MusicBrainz");
};

/** Turns for a script, which runs alone. */
export function soloTurn() {
  let last = 0;
  return async () => {
    await sleep(Math.max(0, last + GAP_MS - Date.now()));
    last = Date.now();
  };
}

// ─── What they send ───────────────────────────────────────────────────────────

type Credit = { name: string; joinphrase?: string; artist: { id: string; name: string } };
export type ReleaseGroup = {
  id: string;
  title: string;
  score?: number;
  "primary-type"?: string | null;
  "secondary-types"?: string[];
  "first-release-date"?: string;
  "artist-credit"?: Credit[];
};
type MbTrack = { id: string; position: number; title: string; length: number | null; "artist-credit"?: Credit[]; recording: { id: string } };
export type Release = {
  id: string;
  date?: string;
  status?: string | null;
  "release-group"?: ReleaseGroup;
  media: { position: number; format?: string | null; "track-count": number; tracks?: MbTrack[] }[];
};
export type Song = { id: string; recordingId: string; title: string; durationMs: number | undefined; trackNumber: number; discNumber: number; credit: Credit[] };

// ─── Matching ─────────────────────────────────────────────────────────────────

const NOT_LETTERS = new RegExp("[^\\p{L}\\p{N}]+", "gu");
/** For comparing titles and names: no case, accents or punctuation. Titles that are only punctuation stay as they are. */
export const plain = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’‘.]/g, "").replace(/&/g, " and ").replace(NOT_LETTERS, " ").trim() || s.trim();

const EXTRAS = "deluxe|remaster|edition|version|anniversary|expanded|explicit|bonus|mono|stereo|reissue|soundtrack";
/** A title without "(Deluxe Edition)", "- 2011 Remaster" and the like. */
export const baseTitle = (s: string) =>
  s
    .replace(new RegExp(`\\s*[(\\[][^)\\]]*(${EXTRAS})[^)\\]]*[)\\]]`, "gi"), "")
    .replace(new RegExp(`\\s+-\\s+[^-]*(${EXTRAS})[^-]*$`, "i"), "")
    .trim() || s;

export const sameTitle = (a: string, b: string) => plain(baseTitle(a)) === plain(baseTitle(b));

/** Quoted for a MusicBrainz search. */
export const quoted = (s: string) => `"${s.replace(/["\\]/g, "\\$&")}"`;

/** Soundtracks, mixtapes and live records can be the album people mean (Purple Rain is a "soundtrack"). These can't. */
const NOT_ALBUMS = new Set(["Remix", "DJ-mix", "Demo", "Interview", "Audiobook", "Audio drama", "Spokenword", "Field recording"]);
const isAlbum = (g: ReleaseGroup) => !g["secondary-types"]?.some((t) => NOT_ALBUMS.has(t));
const typeOf = (g: ReleaseGroup) => (g["primary-type"] === "Album" ? "album" : g["primary-type"] === "EP" ? "ep" : "single");

/**
 * The release group that is this album by this artist, or nothing. Never a near miss: a wrong match would move
 * someone's review. Compilations are skipped (jazz ones often borrow a classic's name), and so is anything that first
 * came out after ours did. Ours can be years later, when it's a reissue.
 */
export function pickReleaseGroup(found: ReleaseGroup[], title: string, artist: string, year?: string | null): ReleaseGroup | undefined {
  const wanted = plain(artist);
  const rank = (g: ReleaseGroup) => ["album", "ep", "single"].indexOf(typeOf(g)) + (g["secondary-types"]?.length ? 3 : 0);
  return found
    .filter((g) => {
      const credit = g["artist-credit"] ?? [];
      const names = [credit.map((c) => c.name + (c.joinphrase ?? "")).join(""), ...credit.flatMap((c) => [c.name, c.artist.name])];
      const first = Number(g["first-release-date"]?.slice(0, 4));
      if (year && first && first > Number(year.slice(0, 4)) + 1) return false;
      return !g["secondary-types"]?.includes("Compilation") && names.some((n) => plain(n) === wanted) && sameTitle(g.title, title);
    })
    .sort((a, b) => rank(a) - rank(b) || (b.score ?? 0) - (a.score ?? 0))[0];
}

/** Of an album's many pressings, one with the usual number of songs, or the number asked for. */
export function pickRelease(releases: Release[], songCount?: number): Release | undefined {
  const count = (r: Release) => r.media.reduce((n, m) => n + m["track-count"], 0);
  const usable = releases.filter((r) => count(r) > 0);
  const howMany = new Map<number, number>();
  for (const r of usable) howMany.set(count(r), (howMany.get(count(r)) ?? 0) + 1);
  const usual = Array.from(howMany).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  const target = songCount !== undefined && howMany.has(songCount) ? songCount : usual;
  // Records and tapes number their songs by side, so CDs and downloads are easier to line up.
  const plainFormat = (r: Release) => r.media.every((m) => !m.format || /CD|Digital/i.test(m.format));
  return usable
    .filter((r) => count(r) === target)
    .sort((a, b) => Number(plainFormat(b)) - Number(plainFormat(a)) || a.media.length - b.media.length || (a.date || "9999").localeCompare(b.date || "9999"))[0];
}

export const songsOf = (release: Release): Song[] =>
  release.media.flatMap((m) =>
    (m.tracks ?? []).map((t) => ({
      id: t.id,
      recordingId: t.recording.id,
      title: t.title,
      durationMs: t.length ?? undefined,
      trackNumber: t.position,
      discNumber: m.position,
      credit: t["artist-credit"] ?? [],
    }))
  );

/** "Song (feat. Someone)" and "Song - Remastered 2011" are both "Song". */
const songKey = (s: string) => plain(baseTitle(s.replace(/\s*[([](feat|ft|with)\b[^)\]]*[)\]]/gi, "").replace(/\s+(feat|ft)\.?\s.*$/i, "")));

type OurSong = { id: string; title: string; trackNumber: number; discNumber: number };

/** Which of our songs is which of theirs, keyed by our id. Each of theirs is used once; anything unsure is left out. */
export function matchSongs(ours: OurSong[], theirs: Song[]): Map<string, Song> {
  const out = new Map<string, Song>();
  const left = new Set(theirs);
  const take = (o: OurSong, t: Song | undefined) => {
    if (!t) return;
    out.set(o.id, t);
    left.delete(t);
  };
  const free = () => Array.from(left);
  const waiting = () => ours.filter((o) => !out.has(o.id));
  for (const o of ours)
    take(o, free().find((t) => t.discNumber === o.discNumber && t.trackNumber === o.trackNumber && songKey(t.title) === songKey(o.title)));
  for (const o of waiting()) {
    const same = free().filter((t) => songKey(t.title) === songKey(o.title));
    if (same.length === 1) take(o, same[0]);
  }
  // Same place on an album of the same length, with one title inside the other ("Intro" and "Intro: Hello").
  if (ours.length === theirs.length)
    for (const o of waiting())
      take(
        o,
        free().find((t) => {
          const [a, b] = [songKey(t.title), songKey(o.title)];
          return t.discNumber === o.discNumber && t.trackNumber === o.trackNumber && (a.includes(b) || b.includes(a));
        })
      );
  return out;
}

export const coverUrl = (releaseGroupId: string) => `https://coverartarchive.org/release-group/${releaseGroupId}/front-500`;
export const releasesPath = (releaseGroupId: string) =>
  `/release?release-group=${releaseGroupId}&inc=recordings+artist-credits+media&status=official&limit=25&fmt=json`;

/** Whether an album has a cover. Only asks where the picture is, without fetching it. A slow answer counts as yes, so a real cover is never lost to it. */
export async function hasCover(releaseGroupId: string): Promise<boolean> {
  const res = await fetch(coverUrl(releaseGroupId), {
    method: "HEAD",
    redirect: "manual",
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  return res?.status !== 404;
}

// ─── The stand-in for SpotifyClient ───────────────────────────────────────────

const DAY = 86_400;
export const isMbid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const HAND_PICKED = new Map(Array.from(MUSICBRAINZ_IDS, ([ours, theirs]) => [theirs, ours]));

type Answers = Pick<SpotifyClient, "search" | "getAlbum" | "getTrack" | "getArtist" | "getArtistAlbums">;

export class MusicBrainzClient implements Answers {
  private readonly ask: Ask;
  /** Someone is waiting on a search, and there are always our own albums to show instead. */
  private readonly askQuickly: Ask;

  constructor(
    private readonly redis: Redis,
    private readonly db: DB
  ) {
    this.ask = asker(sharedTurn(redis));
    this.askQuickly = asker(sharedTurn(redis), 2);
  }

  /** Remembers an answer. Only what they say is kept, not our ids, which can change as more albums are matched. */
  private async remembered<T>(key: string, days: number, find: () => Promise<T>): Promise<T> {
    const full = `musicbrainz:v1:${key}`;
    const have = await this.redis.get(full).catch(() => null);
    if (have) return JSON.parse(have) as T;
    const found = await find();
    await this.redis.setex(full, days * DAY, JSON.stringify(found)).catch(() => undefined);
    return found;
  }

  // ── Their ids and ours ──

  private async albumIds(groups: { id: string; title?: string }[]): Promise<(id: string) => string> {
    const rows = groups.length
      ? await this.db
          .select({ ours: albums.spotifyId, theirs: albums.mbid, title: albums.title })
          .from(albums)
          .where(inArray(albums.mbid, groups.map((g) => g.id)))
          .orderBy(albums.createdAt)
      : [];
    const titles = new Map(groups.map((g) => [g.id, g.title]));
    const saved = new Map<string, string>();
    // An album and its reissue can share one entry there. The one with the plainest title stands for both.
    const plainest = (r: (typeof rows)[number]) => (sameTitle(r.title, titles.get(r.theirs!) ?? "") ? 0 : 1000) + r.title.length;
    for (const r of [...rows].sort((a, b) => plainest(a) - plainest(b))) if (!saved.has(r.theirs!)) saved.set(r.theirs!, r.ours);
    return (id) => saved.get(id) ?? HAND_PICKED.get(id) ?? id;
  }

  private async artistIds(ids: string[]): Promise<(id: string) => string> {
    const rows = ids.length
      ? await this.db.select({ ours: artists.spotifyId, theirs: artists.mbid }).from(artists).where(inArray(artists.mbid, ids))
      : [];
    const saved = new Map(rows.map((r) => [r.theirs, r.ours]));
    return (id) => saved.get(id) ?? id;
  }

  private async toAlbums(groups: ReleaseGroup[], withCover: (id: string) => boolean): Promise<SpotifyAlbumSimple[]> {
    const [albumId, artistId] = await Promise.all([
      this.albumIds(groups),
      this.artistIds(groups.flatMap((g) => (g["artist-credit"] ?? []).map((c) => c.artist.id))),
    ]);
    const ids = groups.map((g) => albumId(g.id));
    // Callers save what they're given, so an album we have is passed back as it is rather than blanked.
    const rows = ids.length ? await this.db.query.albums.findMany({ where: inArray(albums.spotifyId, ids), with: { artist: true } }) : [];
    const saved = new Map(rows.map((r) => [r.spotifyId, simpleAlbum(r)]));
    return groups.map((g, i) => {
      const cover = withCover(g.id) ? [{ url: coverUrl(g.id), width: 500, height: 500 }] : [];
      const ours = saved.get(ids[i]!);
      if (ours) return { ...ours, images: ours.images.length ? ours.images : cover };
      return {
        id: ids[i]!,
        name: g.title,
        album_type: typeOf(g),
        artists: (g["artist-credit"] ?? []).map((c) => ({ id: artistId(c.artist.id), name: c.name })),
        images: cover,
        release_date: g["first-release-date"] ?? "",
        total_tracks: 0,
      };
    });
  }

  // ── Search ──

  /**
   * Albums and artists. MusicBrainz ranks by spelling alone, so the most played come first instead.
   * No songs: they'd need a second request, and songs are only rated as part of their album.
   */
  async search(query: string, type: "album" | "track" | "artist" | "album,artist,track", offset = 0): Promise<SpotifySearchResponse> {
    const none = { items: [], total: 0 };
    if (offset > 0) return { albums: none, artists: none, tracks: none };

    // The wall asks for everything by one artist this way.
    const byArtist = /^artist:"(.+)"$/i.exec(query)?.[1];
    const words = plain(query).split(" ").filter(Boolean).slice(0, 8);
    if (!byArtist && words.length === 0) return { albums: none, artists: none, tracks: none };
    const lucene = byArtist
      ? `artistname:${quoted(byArtist)} AND primarytype:album AND status:official`
      : `${words.map((w) => `(releasegroup:${quoted(w)} OR artist:${quoted(w)})`).join(" AND ")} AND status:official`;

    const found = await this.remembered(`search:${encodeURIComponent(lucene)}`, 7, async () => {
      const answer = await this.askQuickly<{ "release-groups": ReleaseGroup[] }>(
        `/release-group?fmt=json&limit=100&query=${encodeURIComponent(lucene)}`
      );
      const groups = (answer?.["release-groups"] ?? []).filter(isAlbum);
      const listeners = await listenerCounts(groups.map((g) => g.id));
      const typed = plain(query);
      const exact = (g: ReleaseGroup) => Number(plain(g.title) === typed);
      const best = groups
        // An exact title counts for more, but not so much that a demo nobody plays beats a classic.
        .sort((a, b) => (listeners.get(b.id) ?? 0) * (1 + 4 * exact(b)) - (listeners.get(a.id) ?? 0) * (1 + 4 * exact(a)))
        .slice(0, 20);
      const covers = await Promise.all(best.map((g) => hasCover(g.id)));
      return best.filter((_, i) => covers[i]);
    });

    const items = await this.toAlbums(found, () => true);
    // The artists behind those albums whose name has something typed in it.
    const people = new Map<string, { id: string; name: string }>();
    for (const a of items) for (const p of a.artists) if (words.some((w) => plain(p.name).split(" ").includes(w))) people.set(p.id, p);
    return {
      albums: { items, total: items.length },
      artists: { items: Array.from(people.values(), (p) => ({ ...p, images: [], genres: [], popularity: 0 })), total: people.size },
      tracks: none,
    };
  }

  // ── Albums ──

  async getAlbum(id: string): Promise<SpotifyAlbumFull> {
    const saved = await this.db.query.albums.findFirst({ where: eq(albums.spotifyId, id), with: { artist: true, tracks: true } });
    // Everything's here already. MusicBrainz is slow and often busy, so don't ask for nothing.
    if (saved && saved.tracks.length > 0 && saved.tracks.length >= saved.totalTracks) return this.savedAlbum(saved);

    if (!saved && isMbid(id)) {
      const ours = (await this.albumIds([{ id }]))(id);
      if (ours !== id) return this.getAlbum(ours);
    }
    const groupId = saved?.mbid ?? MUSICBRAINZ_IDS.get(id) ?? (isMbid(id) ? id : null);
    if (!groupId) {
      if (saved) return this.savedAlbum(saved);
      throw new MusicBrainzError(`No match for album ${id}`);
    }

    let group: ReleaseGroup | null, songs: Song[], cover: boolean;
    try {
      ({ group, songs, cover } = await this.remembered(`album:${groupId}:${saved?.totalTracks || ""}`, 30, async () => {
        const group = await this.ask<ReleaseGroup>(`/release-group/${groupId}?inc=artist-credits&fmt=json`);
        const answer = await this.ask<{ releases: Release[] }>(releasesPath(groupId));
        const release = pickRelease(answer?.releases ?? [], saved?.totalTracks || undefined);
        return { group, songs: release ? songsOf(release) : [], cover: await hasCover(groupId) };
      }));
    } catch (err) {
      if (saved) return this.savedAlbum(saved);
      throw err;
    }
    if (!group) throw new MusicBrainzError(`No album ${id}`);

    const [album] = await this.toAlbums([group], () => cover);
    const artistId = await this.artistIds(songs.flatMap((s) => s.credit.map((c) => c.artist.id)));
    // Songs we already have keep their ids, because ratings hang off them.
    const known = new Map<Song, string>();
    if (saved) {
      const bySongId = new Map(saved.tracks.map((t) => [t.id, t.spotifyId]));
      for (const [ours, song] of Array.from(matchSongs(saved.tracks, songs))) known.set(song, bySongId.get(ours)!);
    }
    return {
      ...album!,
      id,
      // A cover we have beats none.
      images: album!.images.length || !saved?.coverUrl ? album!.images : [{ url: saved.coverUrl }],
      artists: saved ? [{ id: saved.artist.spotifyId, name: saved.artist.name }] : album!.artists,
      total_tracks: songs.length,
      genres: saved?.artist.genres ?? [],
      popularity: saved?.artist.popularity ?? 0,
      tracks: {
        items: songs.map((s) => ({
          id: known.get(s) ?? s.id,
          name: s.title,
          artists: s.credit.map((c) => ({ id: artistId(c.artist.id), name: c.name })),
          duration_ms: s.durationMs,
          track_number: s.trackNumber,
          disc_number: s.discNumber,
        })),
      },
    };
  }

  private savedAlbum(a: SavedAlbum): SpotifyAlbumFull {
    return {
      ...simpleAlbum(a),
      genres: a.artist.genres,
      popularity: a.artist.popularity,
      tracks: { items: [...a.tracks].sort((x, y) => x.discNumber - y.discNumber || x.trackNumber - y.trackNumber).map((t) => simpleTrack(t, a.artist)) },
    };
  }

  /** Songs are only reachable from an album somebody opened, so they're always saved already. */
  async getTrack(id: string): Promise<SpotifyTrackFull> {
    const t = await this.db.query.tracks.findFirst({ where: eq(tracks.spotifyId, id), with: { artist: true, album: { with: { artist: true } } } });
    if (!t) throw new MusicBrainzError(`No song ${id}`);
    return { ...simpleTrack(t, t.artist), album: simpleAlbum(t.album) };
  }

  // ── Artists ──

  async getArtist(id: string): Promise<SpotifyArtistFull> {
    const saved = await this.db.query.artists.findFirst({ where: eq(artists.spotifyId, id) });
    if (saved)
      return {
        id,
        name: saved.name,
        images: saved.imageUrl ? [{ url: saved.imageUrl }] : [],
        genres: saved.genres,
        popularity: saved.popularity,
      };
    if (!isMbid(id)) throw new MusicBrainzError(`No match for artist ${id}`);
    const found = await this.remembered(`artist:${id}`, 30, () => this.ask<{ name: string }>(`/artist/${id}?fmt=json`));
    if (!found) throw new MusicBrainzError(`No artist ${id}`);
    return { id, name: found.name, images: [], genres: [], popularity: 0 };
  }

  /** Newest first, like Spotify. Kinds are Spotify's too: it files EPs with singles. */
  async getArtistAlbums(id: string, offset = 0, limit = 10, kinds = "album,single,ep"): Promise<{ items: SpotifyAlbumSimple[]; total: number }> {
    const saved = await this.db.query.artists.findFirst({ where: eq(artists.spotifyId, id), columns: { id: true, name: true, mbid: true } });
    const mbid = saved?.mbid ?? (isMbid(id) ? id : null);
    if (!mbid) {
      // An artist we couldn't match: show the albums of theirs we have.
      const rows = saved ? await this.db.query.albums.findMany({ where: eq(albums.artistId, saved.id), with: { artist: true } }) : [];
      const mine = rows.filter((a) => (a.albumType === "album") === kinds.startsWith("album"));
      return { items: mine.slice(offset, offset + limit).map(simpleAlbum), total: mine.length };
    }
    const type = kinds === "album" ? "album" : kinds === "single" ? "single|ep" : "album|single|ep";
    const all = await this.remembered(`artist:${mbid}:${type}`, 7, async () => {
      const answer = await this.ask<{ "release-groups": ReleaseGroup[] }>(
        `/release-group?artist=${mbid}&type=${encodeURIComponent(type)}&inc=artist-credits&limit=100&fmt=json`
      );
      const groups = (answer?.["release-groups"] ?? []).filter((g) => isAlbum(g) && g["first-release-date"]);
      return groups.sort((a, b) => b["first-release-date"]!.localeCompare(a["first-release-date"]!));
    });
    const page = all.slice(offset, offset + limit);
    const covers = new Map(await Promise.all(page.map(async (g) => [g.id, await hasCover(g.id)] as const)));
    return { items: await this.toAlbums(page, (g) => covers.get(g) ?? false), total: all.length };
  }
}

// ─── Our rows in Spotify's shape ──────────────────────────────────────────────

type SavedArtist = typeof artists.$inferSelect;
type SavedTrack = typeof tracks.$inferSelect;
type SavedAlbum = typeof albums.$inferSelect & { artist: SavedArtist; tracks: SavedTrack[] };

const simpleAlbum = (a: Omit<SavedAlbum, "tracks">): SpotifyAlbumSimple => ({
  id: a.spotifyId,
  name: a.title,
  album_type: a.albumType,
  artists: [{ id: a.artist.spotifyId, name: a.artist.name }],
  images: a.coverUrl ? [{ url: a.coverUrl }] : [],
  release_date: a.releaseDate ?? "",
  total_tracks: a.totalTracks,
});

const simpleTrack = (t: SavedTrack, artist: SavedArtist): SpotifyTrackSimple => ({
  id: t.spotifyId,
  name: t.title,
  artists: [{ id: artist.spotifyId, name: artist.name }],
  duration_ms: t.durationMs,
  track_number: t.trackNumber,
  disc_number: t.discNumber,
});

/** How many ListenBrainz members play each album. Only for ordering, so a failure just means a worse order. */
async function listenerCounts(ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  try {
    const res = await fetch("https://api.listenbrainz.org/1/popularity/release-group", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
      body: JSON.stringify({ release_group_mbids: ids }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return new Map();
    const rows = (await res.json()) as { release_group_mbid: string; total_user_count: number | null }[];
    return new Map(rows.map((r) => [r.release_group_mbid, r.total_user_count ?? 0]));
  } catch {
    return new Map();
  }
}
