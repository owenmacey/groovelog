/**
 * Gets our saved albums ready for the MusicBrainz backup, by finding each one there and noting its id
 * (the `mbid` columns). Nothing members see changes. Albums are found through the Spotify link on
 * MusicBrainz where there is one, then the hand-picked list, then by exact title and artist.
 *
 *   pnpm --filter @groovelog/api match-musicbrainz              look only, and say what would change
 *   pnpm --filter @groovelog/api match-musicbrainz --write      save the ids
 *   pnpm --filter @groovelog/api match-musicbrainz --replace    on the day we leave Spotify: also swap Spotify's
 *                                                               titles, covers and photos for MusicBrainz's
 *
 * Uses DATABASE_URL, or the local database from .env.local. Safe to stop and run again: albums that
 * are done are skipped. MusicBrainz is asked once a second.
 */
import { eq, isNotNull } from "drizzle-orm";
import { albumEntries, albums, artists, getDb, tracks } from "@groovelog/db";
import { MUSICBRAINZ_IDS } from "@groovelog/validators/discover";
import { asker, baseTitle, coverUrl, hasCover, matchSongs, pickRelease, pickReleaseGroup, quoted, releasesPath, sameTitle, songsOf, soloTurn } from "../lib/musicbrainz";
import type { Release, ReleaseGroup, Song } from "../lib/musicbrainz";

const REPLACE = process.argv.includes("--replace");
const WRITE = REPLACE || process.argv.includes("--write");

const db = getDb();
const ask = asker(soloTurn(), 40);
console.log(`Database: ${new URL(process.env["DATABASE_URL"]!).host}. ${REPLACE ? "REPLACING Spotify's details" : WRITE ? "Saving ids" : "Only looking"}.`);

const inParts = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

const all = await db.query.albums.findMany({ with: { artist: true, tracks: true } });
const logged = new Set((await db.selectDistinct({ id: albumEntries.albumId }).from(albumEntries)).map((r) => r.id));
type Ours = (typeof all)[number];
const waiting = all.filter((a) => REPLACE || !a.mbid || a.tracks.some((t) => !t.mbid));

// ── 1. Which album is it? ──
const linked = new Map<string, string>(); // our album id → their release
type Links = { resource: string; relations?: { release?: { id: string } }[] };
for (const part of inParts(waiting, 50)) {
  const query = part.map((a) => `resource=${encodeURIComponent(`https://open.spotify.com/album/${a.spotifyId}`)}`).join("&");
  const answer = await ask<{ urls?: Links[] } & Links>(`/url?${query}&inc=release-rels&fmt=json`);
  for (const link of answer?.urls ?? (answer?.resource ? [answer] : [])) {
    const album = part.find((a) => link.resource.endsWith(`/${a.spotifyId}`));
    const release = link.relations?.find((r) => r.release)?.release;
    if (album && release) linked.set(album.id, release.id);
  }
}

const group = new Map<string, ReleaseGroup | { id: string }>();
for (const part of inParts(Array.from(linked), 60)) {
  const answer = await ask<{ releases: Release[] }>(`/release?fmt=json&limit=100&query=${encodeURIComponent(`reid:(${part.map(([, r]) => r).join(" OR ")})`)}`);
  for (const [album, release] of part) {
    const found = answer?.releases.find((r) => r.id === release)?.["release-group"];
    if (found) group.set(album, found);
  }
}
for (const a of waiting) {
  const known = a.mbid ?? MUSICBRAINZ_IDS.get(a.spotifyId);
  if (known) group.set(a.id, { id: known });
}
for (const part of inParts(waiting.filter((a) => !group.has(a.id)), 5)) {
  const query = part.map((a) => `(releasegroup:${quoted(baseTitle(a.title))} AND artist:${quoted(a.artist.name)})`).join(" OR ");
  const answer = await ask<{ "release-groups": ReleaseGroup[] }>(`/release-group?fmt=json&limit=100&query=${encodeURIComponent(query)}`);
  for (const a of part) {
    const found = pickReleaseGroup(answer?.["release-groups"] ?? [], a.title, a.artist.name, a.releaseDate);
    if (found) group.set(a.id, found);
  }
}

// Albums matched on an earlier run come with only an id; their titles are needed to replace Spotify's.
if (REPLACE)
  for (const part of inParts(Array.from(group).filter(([, g]) => !("title" in g)), 60)) {
    const answer = await ask<{ "release-groups": ReleaseGroup[] }>(`/release-group?fmt=json&limit=100&query=${encodeURIComponent(`rgid:(${part.map(([, g]) => g.id).join(" OR ")})`)}`);
    const details = new Map((answer?.["release-groups"] ?? []).map((g) => [g.id, g]));
    for (const [album, g] of part) if (details.has(g.id)) group.set(album, details.get(g.id)!);
  }

// ── 2. Which song is which? ──
const name = (a: Ours) => `${a.title} by ${a.artist.name}${logged.has(a.id) ? " (LOGGED)" : ""}`;
const count = { albums: 0, songs: 0, songsTotal: 0, covers: 0 };
const problems: string[] = [];
const artistIds = new Map<string, string>(); // ours → theirs

for (const a of waiting) {
  const found = group.get(a.id);
  if (!found) {
    problems.push(`No album: ${name(a)}`);
    continue;
  }
  count.albums++;
  let matched = new Map<string, Song>();
  if (a.tracks.length > 0) {
    // The very pressing Spotify has, when it's linked; otherwise the one with the same number of songs.
    const exact = linked.get(a.id);
    let release = exact ? await ask<Release>(`/release/${exact}?inc=recordings+artist-credits&fmt=json`) : null;
    if (!release) release = pickRelease((await ask<{ releases: Release[] }>(releasesPath(found.id)))?.releases ?? [], a.tracks.length) ?? null;
    matched = matchSongs(a.tracks, release ? songsOf(release) : []);
    count.songsTotal += a.tracks.length;
    count.songs += matched.size;
    for (const t of a.tracks) if (!matched.has(t.id)) problems.push(`No song: ${t.discNumber}-${t.trackNumber} ${t.title}, on ${name(a)}`);
    for (const t of a.tracks) {
      const credit = matched.get(t.id)?.credit[0];
      if (credit && t.artistId === a.artistId) artistIds.set(a.artistId, credit.artist.id);
    }
  }
  const cover = REPLACE && (await hasCover(found.id));
  if (cover) count.covers++;
  if (REPLACE && !cover) problems.push(`No cover: ${name(a)}`);

  if (WRITE)
    await db.transaction(async (tx) => {
      // A reissue can share the original's entry, so it keeps the title that tells them apart.
      const title = REPLACE && "title" in found && sameTitle(found.title, a.title) ? { title: found.title } : {};
      await tx
        .update(albums)
        .set({ mbid: found.id, ...title, ...(REPLACE ? { coverUrl: cover ? coverUrl(found.id) : null } : {}) })
        .where(eq(albums.id, a.id));
      for (const [id, song] of Array.from(matched))
        await tx
          .update(tracks)
          .set({ mbid: song.recordingId, ...(REPLACE ? { title: song.title, durationMs: song.durationMs ?? 0, previewUrl: null } : {}) })
          .where(eq(tracks.id, id));
    });
}

// ── 3. Artists, from the albums just matched ──
if (WRITE) {
  const taken = new Set((await db.select({ mbid: artists.mbid }).from(artists).where(isNotNull(artists.mbid))).map((r) => r.mbid));
  for (const [id, mbid] of Array.from(artistIds)) {
    // Two of our artists can turn out to be the same person; the first keeps the id.
    if (taken.has(mbid)) continue;
    taken.add(mbid);
    await db.update(artists).set({ mbid }).where(eq(artists.id, id));
  }
  // MusicBrainz has no photos of artists.
  if (REPLACE) await db.update(artists).set({ imageUrl: null });
}

console.log(`Albums ${count.albums} of ${waiting.length}. Songs ${count.songs} of ${count.songsTotal}. Artists ${artistIds.size}.${REPLACE ? ` Covers ${count.covers}.` : ""}`);
if (problems.length) console.log(`\nTo look at:\n${problems.join("\n")}`);
process.exit(0);
