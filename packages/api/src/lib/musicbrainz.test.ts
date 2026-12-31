import assert from "node:assert/strict";
import { test } from "node:test";
import { matchSongs, pickRelease, pickReleaseGroup, sameTitle } from "./musicbrainz";
import type { Release, ReleaseGroup, Song } from "./musicbrainz";

const group = (title: string, artist: string, extra: Partial<ReleaseGroup> = {}): ReleaseGroup => ({
  id: `${title}/${artist}`,
  title,
  "primary-type": "Album",
  "artist-credit": artist.split(" & ").map((name) => ({ name, joinphrase: " & ", artist: { id: name, name } })),
  ...extra,
});
const song = (n: number, title: string, disc = 1): Song => ({ id: `${disc}-${n}`, recordingId: `r${disc}-${n}`, title, durationMs: 1, trackNumber: n, discNumber: disc, credit: [] });
const ours = (n: number, title: string, disc = 1) => ({ id: `o${disc}-${n}`, title, trackNumber: n, discNumber: disc });

test("titles match without reissue wording, accents or curly quotes", () => {
  assert.ok(sameTitle("Rumours (Deluxe Edition)", "Rumours"));
  assert.ok(sameTitle("Moanin' - Remastered 1999 Version", "Moanin’"));
  assert.ok(sameTitle("Orquídeas", "Orquideas"));
  assert.ok(!sameTitle("OK Computer", "OK Computer OKNOTOK 1997 2017"));
  assert.ok(!sameTitle("( )", "+"));
});

test("a match needs the right artist, and can't have come out after ours", () => {
  const found = [group("Waltz for Debby", "Monica Zetterlund & Bill Evans", { "first-release-date": "1964-12" })];
  assert.equal(pickReleaseGroup(found, "Waltz For Debby", "Bill Evans", "1961"), undefined);
  assert.equal(pickReleaseGroup([group("Blonde", "Someone Else")], "Blonde", "Frank Ocean"), undefined);
});

test("compilations are never picked, and albums beat singles", () => {
  assert.equal(pickReleaseGroup([group("Moanin'", "Art Blakey", { "secondary-types": ["Compilation"] })], "Moanin'", "Art Blakey"), undefined);
  const album = group("Humble", "A");
  assert.equal(pickReleaseGroup([group("Humble", "A", { "primary-type": "Single", score: 100 }), album], "Humble", "A"), album);
});

test("the release has the number of songs asked for, or the usual number", () => {
  const release = (id: string, n: number, format = "CD"): Release => ({ id, media: [{ position: 1, format, "track-count": n }] });
  const all = [release("vinyl", 10, '12" Vinyl'), release("cd", 10), release("deluxe", 14)];
  assert.equal(pickRelease(all)?.id, "cd");
  assert.equal(pickRelease(all, 14)?.id, "deluxe");
  assert.equal(pickRelease(all, 99)?.id, "cd");
  assert.equal(pickRelease([]), undefined);
});

test("songs match by title and place, each used once, and doubtful ones are left out", () => {
  const theirs = [song(1, "Intro"), song(2, "Solo (Reprise)"), song(3, "Solo"), song(4, "Something Else")];
  const got = matchSongs([ours(1, "Intro"), ours(2, "Solo"), ours(3, "Solo (Reprise)"), ours(4, "Not It")], theirs);
  assert.equal(got.get("o1-2")?.title, "Solo");
  assert.equal(got.get("o1-3")?.title, "Solo (Reprise)");
  assert.equal(got.has("o1-4"), false);
  assert.equal(new Set(got.values()).size, got.size);
});

test("guest credits and remaster notes don't stop a song matching", () => {
  const got = matchSongs([ours(1, "Pink Matter (feat. André 3000)"), ours(2, "Dreams - 2004 Remaster")], [song(1, "Pink Matter"), song(2, "Dreams")]);
  assert.equal(got.size, 2);
});
