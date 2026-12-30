"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ArtistStep } from "./ArtistStep";
import type { PickedArtist } from "./ArtistStep";
import { GenreStep } from "./GenreStep";
import { WallStep } from "./WallStep";
import { InviteStep } from "./InviteStep";
import type { WallAlbum } from "./types";
import type { ArtistTile, GenreTile } from "@/lib/onboarding";

type Step = "artists" | "genres" | "wall" | "invite";
const STEPS: Step[] = ["artists", "genres", "wall", "invite"];

/** "Radiohead, Frank Ocean, Fleetwood Mac and 2 more" */
function listOf(items: string[], max = 4): string {
  if (items.length <= max) return new Intl.ListFormat("en-GB", { type: "conjunction" }).format(items);
  return `${items.slice(0, max).join(", ")} and ${items.length - max} more`;
}

/**
 * First-run flow: artists you love → genres you reach for → a wall of albums
 * built from both → open one, rate it track by track → your first log entry
 * → invite friends. Every step can be skipped; skipping always ends on the invite step.
 */
export function WelcomeFlow({
  fallback,
  popularArtists,
  genreTiles,
  restart = false,
  returning = false,
}: {
  fallback: WallAlbum[];
  popularArtists: ArtistTile[];
  genreTiles: GenreTile[];
  /** Start at step 1 even when preferences are already saved, with those filled in. */
  restart?: boolean;
  /** Sent here from the feed because they never did this, so it says why and ends back at the feed. */
  returning?: boolean;
}) {
  const me = trpc.auth.me.useQuery();
  const status = trpc.onboarding.status.useQuery();
  const complete = trpc.onboarding.complete.useMutation();
  const utils = trpc.useUtils();

  const [step, setStep] = useState<Step | null>(null);
  const [loggedCount, setLoggedCount] = useState(0);
  const [picked, setPicked] = useState<PickedArtist[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  /** What was saved before this visit. Skipping a step goes back to it rather than erasing it. */
  const [saved, setSaved] = useState<{ picked: PickedArtist[]; genres: string[] }>({ picked: [], genres: [] });
  const [artistError, setArtistError] = useState<string | null>(null);
  const [genreError, setGenreError] = useState<string | null>(null);
  const [savedSource, setSavedSource] = useState<string | null>(null);
  const [beforeInvite, setBeforeInvite] = useState<Step>("wall");

  const prefs = status.data?.preferences ?? null;

  // Someone coming back after saving preferences picks up at the wall, with their answers filled back in.
  const savedArtists = trpc.useQueries((t) =>
    (prefs?.artistSpotifyIds ?? []).map((id) => t.catalog.getArtist({ spotifyId: id }, { staleTime: Infinity }))
  );
  const savedArtistsReady = savedArtists.every((q) => !q.isPending);
  useEffect(() => {
    if (step !== null) return;
    if (status.isError) {
      setStep("artists");
      return;
    }
    if (!status.data) return;
    if (!prefs) {
      setStep("artists");
      return;
    }
    if (!savedArtistsReady) return;
    const artists = prefs.artistSpotifyIds.flatMap((id, i) => {
      const found = savedArtists[i]?.data?.artist ?? popularArtists.find((a) => a.spotifyId === id);
      return found ? [{ spotifyId: id, name: found.name, imageUrl: found.imageUrl }] : [];
    });
    setPicked(artists);
    setGenres(prefs.genres);
    setSaved({ picked: artists, genres: prefs.genres });
    setSavedSource(prefs.source);
    setStep(restart ? "artists" : "wall");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.data, status.isError, savedArtistsReady, step]);

  const save = trpc.onboarding.savePreferences.useMutation();

  async function buildWall(skipGenres = false) {
    setGenreError(null);
    const g = skipGenres ? saved.genres : genres;
    const input =
      picked.length + g.length > 0
        ? { source: "artists" as const, artistSpotifyIds: picked.map((a) => a.spotifyId), genres: g }
        : { source: "skipped" as const };
    try {
      await save.mutateAsync(input);
      setGenres(g);
      setSaved({ picked, genres: g });
      setSavedSource(input.source);
      await utils.onboarding.getWall.invalidate();
      setStep("wall");
      window.scrollTo({ top: 0 });
    } catch (err) {
      setGenreError(err instanceof Error ? err.message : "That didn’t save. Try again in a minute.");
    }
  }

  function go(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  const username = me.data?.username;
  const profileHref = username ? `/user/${username}` : "/feed";
  const endHref = returning ? "/feed" : profileHref;

  function toInvite() {
    if (step && step !== "invite") setBeforeInvite(step);
    // Recorded now, not at the end: someone who skips and closes the page shouldn't be asked again.
    complete.mutate();
    go("invite");
  }

  async function finish() {
    await complete.mutateAsync().catch(() => undefined);
    window.location.assign(endHref);
  }

  let builtFrom: string | null = null;
  if (savedSource === "artists") {
    const artists = picked.map((a) => a.name);
    if (artists.length && genres.length) builtFrom = `Built from ${listOf(artists, 4)}, plus ${listOf(genres, 3)}.`;
    else if (artists.length) builtFrom = `Built from ${listOf(artists)}.`;
    else if (genres.length) builtFrom = `Built from ${listOf(genres)}.`;
  }

  const stepIndex = step ? STEPS.indexOf(step) : -1;

  return (
    <>
      <header className="sticky top-0 z-40 bg-bg-base">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            href="/feed"
            className="flex items-center gap-2.5 rounded-sm opacity-90 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            <Image src="/logo.png" alt="" width={32} height={32} unoptimized priority />
            <span className="font-display text-xl font-bold tracking-[-0.02em] text-text-primary">Groovelog</span>
          </Link>
          {step !== "invite" && (
          <button
            type="button"
            onClick={toInvite}
            disabled={complete.isPending}
            className="rounded-sm text-sm font-medium text-text-secondary underline-offset-4 transition-colors hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold disabled:opacity-60"
          >
            {loggedCount > 0 ? "Done" : "Skip for now"}
          </button>
          )}
        </div>
        {/* Four steps, filled in as you go. */}
        <div className="grid grid-cols-4 gap-px" aria-hidden>
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn("h-[3px] transition-colors duration-300", i <= stepIndex ? "bg-accent-gold" : "bg-border-default")}
            />
          ))}
        </div>
      </header>

      {step === null && (
        <div className="mx-auto max-w-7xl px-5 pt-16 sm:px-8">
          <div className="h-10 w-80 max-w-full animate-pulse rounded-sm bg-bg-surface" />
          <div className="mt-4 h-5 w-[28rem] max-w-full animate-pulse rounded-sm bg-bg-surface" />
        </div>
      )}

      {step === "artists" && (
        <ArtistStep
          popular={popularArtists}
          picked={picked}
          onPickedChange={setPicked}
          error={artistError}
          returning={returning}
          onNext={() => {
            setArtistError(null);
            go("genres");
          }}
          onSkip={() => {
            setPicked(saved.picked);
            go("genres");
          }}
        />
      )}

      {step === "genres" && (
        <GenreStep
          tiles={genreTiles}
          genres={genres}
          onGenresChange={(g) => {
            setGenres(g);
            setGenreError(null);
          }}
          saving={save.isPending}
          error={genreError}
          onBack={() => go("artists")}
          onNext={() => buildWall()}
          onSkip={() => buildWall(true)}
        />
      )}

      {step === "wall" && (
        <WallStep
          fallback={fallback}
          profileHref={profileHref}
          builtFrom={builtFrom}
          onChangePreferences={() => go("artists")}
          hasPublishedEntry={status.data?.hasPublishedEntry ?? false}
          onLogged={() => setLoggedCount((n) => n + 1)}
          onFinish={toInvite}
        />
      )}

      {step === "invite" && (
        <InviteStep username={username ?? null} finishing={complete.isPending} finishLabel={returning ? "Go to my feed" : "Go to my profile"} onBack={() => go(beforeInvite)} onFinish={finish} />
      )}
    </>
  );
}
