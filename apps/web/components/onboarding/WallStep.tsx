"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { AlbumSheet } from "./AlbumSheet";
import type { WallAlbum } from "./types";

const MIN_WALL = 24;
const MAX_WALL = 60;

export function WallStep({
  fallback,
  profileHref,
  builtFrom,
  hasPublishedEntry,
  onChangePreferences,
  onLogged,
  onFinish,
}: {
  fallback: WallAlbum[];
  profileHref: string;
  /** Names what the wall came from, e.g. "Built from Radiohead, Frank Ocean and Shoegaze." */
  builtFrom: string | null;
  /** Already had a published entry before this visit (so the next one isn't their "first"). */
  hasPublishedEntry: boolean;
  onChangePreferences: () => void;
  onLogged: () => void;
  onFinish: () => void;
}) {
  const wallQuery = trpc.onboarding.getWall.useQuery(undefined, { staleTime: Infinity, retry: 1 });
  const [open, setOpen] = useState<WallAlbum | null>(null);
  const [logged, setLogged] = useState<Record<string, string>>({}); // spotifyId → entryId

  const source = wallQuery.data?.source ?? null;
  const personal = wallQuery.data?.albums ?? [];

  // Top a short wall up with well-known records so there's always enough to pick from.
  const { albums, toppedUp } = useMemo(() => {
    const seen = new Set(personal.map((a) => a.spotifyId));
    const out = personal.slice(0, MAX_WALL);
    let added = 0;
    if (out.length < MIN_WALL) {
      for (const a of fallback) {
        if (out.length >= Math.max(MIN_WALL, 40)) break;
        if (seen.has(a.spotifyId)) continue;
        out.push(a);
        added++;
      }
    }
    return { albums: out, toppedUp: added > 0 && personal.length > 0 };
  }, [personal, fallback]);

  const loggedCount = Object.keys(logged).length;

  const filler = "plus some well-known records to fill out the wall.";
  let note: string;
  if (source === "lastfm" || source === "artists") {
    const base = builtFrom ?? (source === "lastfm" ? "Your most played albums on Last.fm." : "Built from what you picked.");
    note = toppedUp ? `${base.replace(/\.$/, "")}, ${filler}` : base;
  } else {
    note = "Some well-known records, since you skipped telling us what you like.";
  }

  return (
    <main className="pb-24">
      <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pt-14">
        <p className="font-mono text-xs text-text-secondary">Step 3 of 4</p>
        <h1 className="mt-3 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary [text-wrap:balance] sm:text-5xl">
          {loggedCount > 0 ? "That’s your log started." : "Pick one you’ve heard."}
        </h1>
        <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-text-secondary sm:text-lg">
          {loggedCount > 0
            ? "Rate another while you’re here, or move on when you’re ready."
            : "Open it, rate the tracks you remember, then give the album an overall rating of its own."}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-secondary">
          {!wallQuery.isLoading && <span>{note}</span>}
          <button
            type="button"
            onClick={onChangePreferences}
            className="rounded-sm font-medium text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            Change what it’s built from
          </button>
          {loggedCount > 0 && (
            <Link
              href={profileHref}
              onClick={(e) => {
                e.preventDefault();
                onFinish();
              }}
              className="rounded-sm font-semibold text-accent-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
            >
              Next: invite friends
            </Link>
          )}
        </div>
      </div>

      {wallQuery.isLoading ? (
        <div>
          <p className="mx-auto max-w-7xl px-5 pb-4 text-sm text-text-secondary sm:px-8" aria-live="polite">
            Putting your wall together. This can take a few seconds.
          </p>
          <div className="grid grid-cols-3 gap-px bg-bg-base sm:grid-cols-5 lg:grid-cols-8">
            {Array.from({ length: 24 }, (_, i) => (
              <div key={i} className="aspect-square animate-pulse bg-bg-surface" style={{ animationDelay: `${(i % 8) * 80}ms` }} />
            ))}
          </div>
        </div>
      ) : albums.length === 0 ? (
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <p className="max-w-[60ch] text-base text-text-secondary">
            We couldn’t load any albums just now.{" "}
            <Link href="/search" className="font-semibold text-accent-gold underline-offset-4 hover:underline">
              Search for one instead
            </Link>
            .
          </p>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-3 gap-px bg-bg-base sm:grid-cols-5 lg:grid-cols-8">
            {albums.map((a, i) => (
              <li key={a.spotifyId} className="wall-cover" style={{ animationDelay: `${((i % 8) + Math.floor(i / 8)) * 40}ms` }}>
                <WallCoverButton album={a} logged={Boolean(logged[a.spotifyId])} priority={i < 16} onOpen={() => setOpen(a)} />
              </li>
            ))}
          </ul>
          <p className="mx-auto mt-8 max-w-7xl px-5 text-sm text-text-secondary sm:px-8">
            Not seeing one you know?{" "}
            <Link href="/search" className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
              Search for any album
            </Link>
          </p>
        </>
      )}

      {open && (
        <AlbumSheet
          album={open}
          loggedEntryId={logged[open.spotifyId] ?? null}
          isFirst={loggedCount === 0 && !hasPublishedEntry}
          profileHref={profileHref}
          onClose={() => setOpen(null)}
          onFinish={onFinish}
          onLogged={(entryId) => {
            if (!logged[open.spotifyId]) onLogged();
            setLogged((l) => ({ ...l, [open.spotifyId]: entryId }));
          }}
        />
      )}
    </main>
  );
}

function WallCoverButton({
  album,
  logged,
  priority,
  onOpen,
}: {
  album: WallAlbum;
  logged: boolean;
  priority: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${album.title} by ${album.artist}${logged ? ", in your log" : ""}`}
      className="group relative block aspect-square w-full overflow-hidden bg-bg-surface focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
    >
      <Image
        src={album.coverUrl}
        alt=""
        fill
        sizes="(min-width: 1024px) 12.5vw, (min-width: 640px) 20vw, 33vw"
        priority={priority}
        className={`object-cover transition-[filter,transform] duration-500 ease-out group-hover:scale-[1.03] group-hover:brightness-110 ${logged ? "brightness-[0.45]" : ""}`}
      />
      {logged && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-[rgba(13,12,10,0.90)] px-2.5 py-1 text-xs font-semibold text-accent-gold">
            <Check className="h-3.5 w-3.5" aria-hidden />
            In your log
          </span>
        </span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full bg-[rgba(13,12,10,0.90)] px-2.5 py-2 text-left transition-transform duration-300 ease-out group-hover:translate-y-0 group-focus-visible:translate-y-0">
        <span className="block truncate text-[13px] font-semibold leading-tight text-text-primary">{album.title}</span>
        <span className="block truncate text-xs leading-tight text-text-secondary">
          {album.artist}
          {album.plays !== null && album.plays > 0 && (
            <span className="font-mono"> · {album.plays.toLocaleString("en-GB")} plays</span>
          )}
        </span>
      </span>
    </button>
  );
}
