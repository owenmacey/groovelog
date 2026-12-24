"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Check, Search } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { StepFooter } from "./StepFooter";
import type { ArtistTile } from "@/lib/onboarding";

export type PickedArtist = { spotifyId: string; name: string; imageUrl: string | null };
export type LastfmPeriod = "7day" | "1month" | "3month" | "6month" | "12month" | "overall";
export type LastfmChoice = { enabled: boolean; username: string; period: LastfmPeriod };

const MAX_ARTISTS = 30;

const PERIODS: { value: LastfmPeriod; label: string }[] = [
  { value: "1month", label: "Last month" },
  { value: "3month", label: "Last 3 months" },
  { value: "6month", label: "Last 6 months" },
  { value: "12month", label: "Last 12 months" },
  { value: "overall", label: "All time" },
];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function ArtistStep({
  popular,
  picked,
  onPickedChange,
  lastfmAvailable,
  lastfm,
  onLastfmChange,
  error,
  onNext,
  onSkip,
}: {
  popular: ArtistTile[];
  picked: PickedArtist[];
  onPickedChange: (p: PickedArtist[]) => void;
  lastfmAvailable: boolean;
  lastfm: LastfmChoice;
  onLastfmChange: (l: LastfmChoice) => void;
  error: string | null;
  onNext: () => void;
  onSkip: () => void;
}) {
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 300);
  const searching = debounced.length >= 2;
  const search = trpc.catalog.search.useQuery(
    { query: debounced, type: "artist" },
    { enabled: searching, staleTime: 60_000 }
  );

  const pickedIds = new Set(picked.map((a) => a.spotifyId));
  const popularIds = new Set(popular.map((a) => a.spotifyId));

  function toggle(a: PickedArtist) {
    if (pickedIds.has(a.spotifyId)) onPickedChange(picked.filter((p) => p.spotifyId !== a.spotifyId));
    else if (picked.length < MAX_ARTISTS) onPickedChange([...picked, a]);
  }

  // Anyone picked from search sits at the front of the wall, so every pick stays visible.
  const wall: PickedArtist[] = [...picked.filter((p) => !popularIds.has(p.spotifyId)), ...popular];
  const results: PickedArtist[] = searching
    ? (search.data?.artists ?? []).slice(0, 8).map((a) => ({ spotifyId: a.spotifyId, name: a.name, imageUrl: a.imageUrl }))
    : [];

  const usingLastfm = lastfmAvailable && lastfm.enabled;
  const canContinue = usingLastfm ? lastfm.username.trim().length >= 2 : picked.length > 0;

  return (
    <>
      <main className="pb-16">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pt-14">
          <p className="font-mono text-xs text-text-secondary">Step 1 of 4</p>
          <h1 className="mt-3 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary [text-wrap:balance] sm:text-5xl">
            Who do you listen to?
          </h1>
          <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-text-secondary sm:text-lg">
            {usingLastfm
              ? "We’ll start from the albums you’ve played most on Last.fm."
              : "Tap the artists you love. Search for anyone who isn’t here."}
          </p>

          {usingLastfm ? (
            <LastfmForm lastfm={lastfm} onChange={onLastfmChange} />
          ) : (
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <label className="relative block w-full max-w-xl">
                <span className="sr-only">Search for an artist</span>
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-tertiary" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search for an artist"
                  autoComplete="off"
                  className="h-12 w-full rounded-sm border border-border-default bg-bg-elevated pl-12 pr-4 text-base text-text-primary placeholder:text-text-tertiary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
                />
              </label>
              {lastfmAvailable && (
                <button
                  type="button"
                  onClick={() => onLastfmChange({ ...lastfm, enabled: true })}
                  className="rounded-sm text-sm font-medium text-text-secondary underline underline-offset-4 decoration-border-strong transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
                >
                  Use my Last.fm instead
                </button>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-error">
              {error}
            </p>
          )}
        </div>

        {!usingLastfm && searching && (
          <section aria-label="Search results" className="pb-10">
            <p className="mx-auto max-w-7xl px-5 pb-3 text-sm text-text-secondary sm:px-8">
              {search.isLoading
                ? "Searching…"
                : search.isError
                  ? "Search isn’t working right now. Try again in a minute."
                  : results.length === 0
                    ? `No artists called “${debounced}”.`
                    : `Results for “${debounced}”`}
            </p>
            {results.length > 0 && (
              <ArtistGrid artists={results} pickedIds={pickedIds} onToggle={toggle} />
            )}
          </section>
        )}

        {!usingLastfm && (
          <section aria-label="Artists to pick from">
            {searching && (
              <p className="mx-auto max-w-7xl px-5 pb-3 text-sm text-text-secondary sm:px-8">Or pick from these</p>
            )}
            {wall.length > 0 ? (
              <ArtistGrid artists={wall} pickedIds={pickedIds} onToggle={toggle} animate />
            ) : (
              <p className="mx-auto max-w-7xl px-5 text-sm text-text-secondary sm:px-8">
                Couldn’t load the artist wall just now. Search for someone above.
              </p>
            )}
          </section>
        )}
      </main>

      <StepFooter onSkip={onSkip} continueLabel="Continue" canContinue={canContinue} onContinue={onNext}>
        {usingLastfm ? (
          <p className="text-sm text-text-secondary">
            {lastfm.username.trim() ? (
              <>
                Last.fm: <span className="font-semibold text-text-primary">{lastfm.username.trim()}</span>
              </>
            ) : (
              "Type your Last.fm username."
            )}
          </p>
        ) : (
          <PickedSummary picked={picked} />
        )}
      </StepFooter>
    </>
  );
}

function PickedSummary({ picked }: { picked: PickedArtist[] }) {
  if (picked.length === 0) {
    return <p className="text-sm text-text-secondary">Pick a few. Three or more makes a better wall.</p>;
  }
  const shown = picked.slice(-6);
  return (
    <div className="flex items-center gap-3">
      <ul className="hidden items-center gap-1 sm:flex" aria-hidden>
        {shown.map((a) => (
          <li key={a.spotifyId} className="relative h-9 w-9 overflow-hidden rounded-sm bg-bg-elevated">
            {a.imageUrl && <Image src={a.imageUrl} alt="" fill sizes="36px" className="object-cover" />}
          </li>
        ))}
      </ul>
      <p className="min-w-0 truncate text-sm text-text-secondary">
        <span className="font-semibold text-text-primary">{picked.length} picked</span>
        <span className="hidden md:inline">
          {" "}
          · {picked.slice(0, 3).map((a) => a.name).join(", ")}
          {picked.length > 3 ? ` and ${picked.length - 3} more` : ""}
        </span>
      </p>
    </div>
  );
}

function ArtistGrid({
  artists,
  pickedIds,
  onToggle,
  animate = false,
}: {
  artists: PickedArtist[];
  pickedIds: Set<string>;
  onToggle: (a: PickedArtist) => void;
  animate?: boolean;
}) {
  return (
    <ul className="grid grid-cols-3 gap-px bg-bg-base sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
      {artists.map((a, i) => (
        <li
          key={a.spotifyId}
          className={animate ? "wall-cover" : undefined}
          style={animate ? { animationDelay: `${((i % 8) + Math.floor(i / 8)) * 35}ms` } : undefined}
        >
          <ArtistTileButton artist={a} picked={pickedIds.has(a.spotifyId)} priority={i < 16} onToggle={() => onToggle(a)} />
        </li>
      ))}
    </ul>
  );
}

function ArtistTileButton({
  artist,
  picked,
  priority,
  onToggle,
}: {
  artist: PickedArtist;
  picked: boolean;
  priority: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={picked}
      className="group relative block aspect-square w-full overflow-hidden bg-bg-surface focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
    >
      {artist.imageUrl ? (
        <Image
          src={artist.imageUrl}
          alt=""
          fill
          sizes="(min-width: 1024px) 12.5vw, (min-width: 768px) 17vw, (min-width: 640px) 25vw, 33vw"
          priority={priority}
          className="object-cover transition-[filter,transform] duration-300 ease-out group-hover:scale-[1.03] group-hover:brightness-110"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center font-display text-4xl font-bold text-text-tertiary">
          {artist.name.charAt(0)}
        </span>
      )}
      {/* Picked: gold frame and check, so the wall shows your choices at a glance. */}
      <span
        className={cn(
          "pointer-events-none absolute inset-0 transition-[box-shadow] duration-150",
          picked ? "shadow-[inset_0_0_0_3px_var(--accent-gold)]" : "shadow-none"
        )}
      />
      {picked && (
        <span className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-sm bg-accent-gold text-text-inverse">
          <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
        </span>
      )}
      <span
        className={cn(
          "absolute inset-x-0 bottom-0 px-2.5 py-2 text-left transition-colors",
          picked ? "bg-accent-gold text-text-inverse" : "bg-[rgba(13,12,10,0.85)] text-text-primary"
        )}
      >
        <span className="block truncate text-[13px] font-semibold leading-tight sm:text-sm">{artist.name}</span>
      </span>
    </button>
  );
}

function LastfmForm({ lastfm, onChange }: { lastfm: LastfmChoice; onChange: (l: LastfmChoice) => void }) {
  return (
    <div className="mt-8 max-w-xl">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-text-secondary">Last.fm username</span>
          <input
            value={lastfm.username}
            onChange={(e) => onChange({ ...lastfm, username: e.target.value })}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={15}
            autoFocus
            className="h-12 w-full rounded-sm border border-border-default bg-bg-elevated px-3 text-base text-text-primary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-text-secondary">Top albums from</span>
          <select
            value={lastfm.period}
            onChange={(e) => onChange({ ...lastfm, period: e.target.value as LastfmPeriod })}
            className="h-12 w-full rounded-sm border border-border-default bg-bg-elevated px-3 text-base text-text-primary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mt-3 text-sm text-text-secondary">
        We only read your top albums. Nothing gets posted to Last.fm.{" "}
        <button
          type="button"
          onClick={() => onChange({ ...lastfm, enabled: false })}
          className="rounded-sm font-medium text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
        >
          Pick artists instead
        </button>
      </p>
    </div>
  );
}
