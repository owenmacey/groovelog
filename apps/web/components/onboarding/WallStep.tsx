"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { WallCover, wallCoverClass } from "@/components/catalog/WallCover";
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
  const [logged, setLogged] = useState<Record<string, string>>({}); // spotifyId → entryId, on this visit

  const [drafted, setDrafted] = useState<Record<string, string>>({}); // the same, for ones saved as drafts

  const source = wallQuery.data?.source ?? null;
  const personal = wallQuery.data?.albums ?? [];
  const inLog: Record<string, string> = { ...wallQuery.data?.logged, ...logged };
  const inDrafts: Record<string, string> = { ...wallQuery.data?.drafts, ...drafted };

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
  if (source === "artists") {
    const base = builtFrom ?? "Built from what you picked.";
    note = toppedUp ? `${base.replace(/\.$/, "")}, ${filler}` : base;
  } else {
    note = "Some well-known records, since you skipped telling us what you like.";
  }

  return (
    <main className="pb-24">
      <div className="mx-auto max-w-7xl px-5 pb-8 pt-10 sm:px-8 sm:pt-14">
        <p className="font-mono text-xs text-text-secondary">Step 3 of 4</p>
        <h1 className="mt-3 font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary [text-wrap:balance] sm:text-5xl">
          {loggedCount === 0 ? "Pick one you’ve heard." : hasPublishedEntry ? "That’s in your log." : "That’s your log started."}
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
                <WallCoverButton album={a} logged={Boolean(inLog[a.spotifyId])} draft={Boolean(inDrafts[a.spotifyId])} priority={i < 16} onOpen={() => setOpen(a)} />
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
          loggedEntryId={inLog[open.spotifyId] ?? null}
          draftEntryId={inDrafts[open.spotifyId] ?? null}
          isFirst={loggedCount === 0 && !hasPublishedEntry}
          profileHref={profileHref}
          onClose={() => setOpen(null)}
          onFinish={onFinish}
          onDrafted={(entryId) => setDrafted((d) => ({ ...d, [open.spotifyId]: entryId }))}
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
  draft,
  priority,
  onOpen,
}: {
  album: WallAlbum;
  logged: boolean;
  draft: boolean;
  priority: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${album.title} by ${album.artist}${logged ? ", in your log" : draft ? ", in your drafts" : ""}`}
      className={wallCoverClass}
    >
      <WallCover album={album} logged={logged} draft={draft && !logged} eager={priority} />
    </button>
  );
}
