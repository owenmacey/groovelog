"use client";

import { useState } from "react";
import Image from "next/image";
import { Check, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { StepFooter } from "./StepFooter";
import type { GenreTile } from "@/lib/onboarding";

const MAX_GENRES = 12;

export function GenreStep({
  tiles,
  genres,
  onGenresChange,
  saving,
  error,
  onBack,
  onNext,
  onSkip,
}: {
  tiles: GenreTile[];
  genres: string[];
  onGenresChange: (g: string[]) => void;
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  const [draft, setDraft] = useState("");
  const lower = new Set(genres.map((g) => g.toLowerCase()));
  const tileNames = new Set(tiles.map((t) => t.genre.toLowerCase()));
  const custom = genres.filter((g) => !tileNames.has(g.toLowerCase()));
  const full = genres.length >= MAX_GENRES;

  function toggle(genre: string) {
    if (lower.has(genre.toLowerCase())) onGenresChange(genres.filter((g) => g.toLowerCase() !== genre.toLowerCase()));
    else if (!full) onGenresChange([...genres, genre]);
  }

  function addDraft(e: React.FormEvent) {
    e.preventDefault();
    const value = draft.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!value || full) return;
    // Typing a genre that has a tile just picks the tile.
    const tile = tiles.find((t) => t.genre.toLowerCase() === value.toLowerCase());
    const name = tile?.genre ?? value;
    if (!lower.has(name.toLowerCase())) onGenresChange([...genres, name]);
    setDraft("");
  }

  return (
    <>
      <main className="pb-16">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pt-14">
          <p className="font-mono text-xs text-text-secondary">Step 2 of 4</p>
          <h1 className="mt-3 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary [text-wrap:balance] sm:text-5xl">
            What do you usually reach for?
          </h1>
          <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-text-secondary sm:text-lg">
            Pick the genres that fit. If yours isn’t here, type it in.
          </p>

          <form onSubmit={addDraft} className="mt-8 flex w-full max-w-xl gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Add a genre</span>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Add a genre, like city pop or drill"
                maxLength={40}
                disabled={full}
                className="h-12 w-full rounded-sm border border-border-default bg-bg-elevated px-4 text-base text-text-primary placeholder:text-text-secondary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold disabled:opacity-60"
              />
            </label>
            <button
              type="submit"
              disabled={!draft.trim() || full}
              className="inline-flex h-12 items-center gap-1.5 rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add
            </button>
          </form>

          {custom.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Genres you added">
              {custom.map((g) => (
                <li key={g}>
                  <button
                    type="button"
                    onClick={() => toggle(g)}
                    aria-label={`Remove ${g}`}
                    className="inline-flex h-9 items-center gap-2 rounded-sm bg-accent-gold px-3 text-sm font-semibold text-text-inverse transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
                  >
                    {g}
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-error">
              {error}
            </p>
          )}
        </div>

        <ul className="grid grid-cols-2 gap-px bg-bg-base sm:grid-cols-4 lg:grid-cols-6" aria-label="Genres">
          {tiles.map((t, i) => (
            <li key={t.genre} className="wall-cover" style={{ animationDelay: `${((i % 6) + Math.floor(i / 6)) * 40}ms` }}>
              <GenreTileButton tile={t} picked={lower.has(t.genre.toLowerCase())} onToggle={() => toggle(t.genre)} />
            </li>
          ))}
        </ul>
      </main>

      <StepFooter
        onBack={onBack}
        onSkip={onSkip}
        continueLabel="Build my wall"
        canContinue={!saving}
        loading={saving}
        onContinue={onNext}
      >
        <p className="min-w-0 truncate text-sm text-text-secondary">
          {genres.length === 0 ? (
            "Optional. Pick as many as you like."
          ) : (
            <>
              <span className="font-semibold text-text-primary">{genres.length} picked</span>
              <span className="hidden md:inline"> · {genres.join(", ")}</span>
            </>
          )}
        </p>
      </StepFooter>
    </>
  );
}

function GenreTileButton({ tile, picked, onToggle }: { tile: GenreTile; picked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={picked}
      className="group relative block aspect-square w-full overflow-hidden bg-bg-surface text-left focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
    >
      {tile.coverUrl && (
        <Image
          src={tile.coverUrl}
          alt=""
          fill
          sizes="(min-width: 1024px) 17vw, (min-width: 640px) 25vw, 50vw"
          className={cn(
            "object-cover transition-[filter,transform] duration-300 ease-out group-hover:scale-[1.03]",
            picked ? "brightness-100" : "brightness-[0.6] group-hover:brightness-[0.8]"
          )}
        />
      )}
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
          "absolute inset-x-0 bottom-0 px-3 py-2.5 transition-colors",
          picked ? "bg-accent-gold text-text-inverse" : "bg-[rgba(13,12,10,0.82)] text-text-primary"
        )}
      >
        <span className="block font-display text-xl font-bold leading-tight tracking-[-0.01em] sm:text-2xl">{tile.genre}</span>
        <span className={cn("mt-0.5 block truncate text-xs", picked ? "text-text-inverse/75" : "text-text-secondary")}>
          {tile.example}
        </span>
      </span>
    </button>
  );
}
