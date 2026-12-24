"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ArtistStep } from "./ArtistStep";
import type { LastfmChoice, LastfmPeriod, PickedArtist } from "./ArtistStep";
import { GenreStep } from "./GenreStep";
import { WallStep } from "./WallStep";
import { InviteStep } from "./InviteStep";
import type { WallAlbum } from "./types";
import type { ArtistTile, GenreTile } from "@/lib/onboarding";

type Step = "artists" | "genres" | "wall" | "invite";
const STEPS: Step[] = ["artists", "genres", "wall", "invite"];

const PERIOD_LABELS: Record<LastfmPeriod, string> = {
  "7day": "last 7 days",
  "1month": "last month",
  "3month": "last 3 months",
  "6month": "last 6 months",
  "12month": "last 12 months",
  overall: "all time",
};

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
}: {
  fallback: WallAlbum[];
  popularArtists: ArtistTile[];
  genreTiles: GenreTile[];
  /** Start at step 1 even when preferences are already saved. */
  restart?: boolean;
}) {
  const me = trpc.auth.me.useQuery();
  const status = trpc.onboarding.status.useQuery();
  const complete = trpc.onboarding.complete.useMutation();
  const utils = trpc.useUtils();

  const [step, setStep] = useState<Step | null>(null);
  const [loggedCount, setLoggedCount] = useState(0);
  const [picked, setPicked] = useState<PickedArtist[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [lastfm, setLastfm] = useState<LastfmChoice>({ enabled: false, username: "", period: "12month" });
  const [artistError, setArtistError] = useState<string | null>(null);
  const [genreError, setGenreError] = useState<string | null>(null);
  const [savedSource, setSavedSource] = useState<string | null>(null);
  const [beforeInvite, setBeforeInvite] = useState<Step>("wall");

  const prefs = status.data?.preferences ?? null;

  // Someone coming back after saving preferences picks up at the wall, with their answers filled back in.
  const savedArtists = trpc.useQueries((t) =>
    (prefs?.artistSpotifyIds ?? []).map((id) => t.catalog.getArtist({ spotifyId: id }, { staleTime: Infinity }))
  );
  const savedArtistsReady = savedArtists.every((q) => q.isSuccess);
  useEffect(() => {
    if (step !== null) return;
    if (status.isError) {
      setStep("artists");
      return;
    }
    if (!status.data) return;
    if (!prefs || restart) {
      setStep("artists");
      return;
    }
    if (!savedArtistsReady) return;
    setPicked(
      savedArtists.map((q) => ({ spotifyId: q.data!.artist.spotifyId, name: q.data!.artist.name, imageUrl: q.data!.artist.imageUrl }))
    );
    setGenres(prefs.genres);
    if (prefs.source === "lastfm" && prefs.lastfmUsername) {
      setLastfm({ enabled: true, username: prefs.lastfmUsername, period: (prefs.lastfmPeriod ?? "12month") as LastfmPeriod });
    }
    setSavedSource(prefs.source);
    setStep("wall");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.data, status.isError, savedArtistsReady, step]);

  const save = trpc.onboarding.savePreferences.useMutation();

  async function buildWall(skipGenres = false) {
    setGenreError(null);
    const g = skipGenres ? [] : genres;
    const usingLastfm = status.data?.lastfmAvailable && lastfm.enabled;
    const input = usingLastfm
      ? { source: "lastfm" as const, lastfmUsername: lastfm.username.trim(), lastfmPeriod: lastfm.period, genres: g }
      : picked.length + g.length > 0
        ? { source: "artists" as const, artistSpotifyIds: picked.map((a) => a.spotifyId), genres: g }
        : { source: "skipped" as const };
    try {
      await save.mutateAsync(input);
      if (skipGenres) setGenres([]);
      setSavedSource(input.source);
      await utils.onboarding.getWall.invalidate();
      setStep("wall");
      window.scrollTo({ top: 0 });
    } catch (err) {
      const message = err instanceof Error ? err.message : "That didn’t save. Try again in a minute.";
      // A Last.fm problem belongs on the step where the username was typed.
      if (input.source === "lastfm") {
        setArtistError(message);
        setStep("artists");
      } else {
        setGenreError(message);
      }
    }
  }

  function go(next: Step) {
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  const username = me.data?.username;
  const profileHref = username ? `/user/${username}` : "/feed";

  function toInvite() {
    if (step && step !== "invite") setBeforeInvite(step);
    go("invite");
  }

  async function finish() {
    await complete.mutateAsync().catch(() => undefined);
    window.location.assign(profileHref);
  }

  let builtFrom: string | null = null;
  if (savedSource === "lastfm") {
    builtFrom = `Your most played albums on Last.fm (${PERIOD_LABELS[lastfm.period]})${genres.length ? `, plus ${listOf(genres, 3)}` : ""}.`;
  } else if (savedSource === "artists") {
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
            href="/"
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
          lastfmAvailable={status.data?.lastfmAvailable ?? false}
          lastfm={lastfm}
          onLastfmChange={(l) => {
            setLastfm(l);
            setArtistError(null);
          }}
          error={artistError}
          onNext={() => {
            setArtistError(null);
            go("genres");
          }}
          onSkip={() => {
            setPicked([]);
            setLastfm((l) => ({ ...l, enabled: false }));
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
        <InviteStep username={username ?? null} finishing={complete.isPending} onBack={() => go(beforeInvite)} onFinish={finish} />
      )}
    </>
  );
}
