"use client";

import { useState } from "react";
import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { formatRating } from "@/lib/utils";
import { TopTracksPicker } from "./TopTracksPicker";

type TopRatedData = inferRouterOutputs<AppRouter>["entry"]["getTopRated"];

const ALBUMS_SHOWN = 4;
const MIN_TRACKS = 10;

/** Four big covers: the first thing to look at on a profile, so nothing sits beside them. */
export function TopAlbums({ topAlbums }: Pick<TopRatedData, "topAlbums">) {
  // With only four albums logged, a top four is just the log again.
  if (topAlbums.length <= ALBUMS_SHOWN) return null;

  return (
    <section>
      <h2 className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">Top-rated albums</h2>
      <ol className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 lg:gap-x-6">
        {topAlbums.slice(0, ALBUMS_SHOWN).map((e) => (
          <li key={e.id} className="min-w-0">
            <Link href={`/entry/${e.id}`} className="group block">
              <div className="aspect-square bg-bg-elevated">
                {e.album.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.album.coverUrl} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="mt-3 flex items-baseline gap-3">
                <p className="min-w-0 flex-1 truncate text-base font-semibold leading-snug text-text-primary underline-offset-4 group-hover:underline">
                  {e.album.title}
                </p>
                {e.overallRating !== null && (
                  <p className="font-semibold text-accent-gold">
                    <span className="sr-only">Rated </span>
                    {formatRating(e.overallRating)}
                  </p>
                )}
              </div>
              <p className="truncate text-sm text-text-secondary">{e.album.artist.name}</p>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TopTracks({ topTracks, spread, canPick }: Pick<TopRatedData, "topTracks" | "spread"> & { canPick: boolean }) {
  const [picking, setPicking] = useState(false);
  const picked = topTracks.some((t) => t.pick !== null);
  if (!picked && spread.reduce((a, b) => a + b, 0) < MIN_TRACKS) return null;

  return (
    <section className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="font-display text-xl font-bold tracking-[-0.01em]">{picked ? "Top tracks" : "Top-rated tracks"}</h2>
        {canPick && (
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="-my-2 inline-flex h-10 items-center rounded-sm px-2 text-sm font-medium text-text-secondary underline-offset-4 hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            {picked ? "Change" : "Pick your five"}
          </button>
        )}
      </div>
      <ol className="space-y-3">
        {topTracks.map((t) => (
          <li key={t.id}>
            <Link href={`/entry/${t.entryId}`} className="group flex items-center gap-3.5">
              <span className="h-11 w-11 shrink-0 bg-bg-elevated">
                {t.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.coverUrl} alt="" className="h-full w-full object-cover" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium leading-snug text-text-primary underline-offset-4 group-hover:underline">
                  {t.title}
                </span>
                <span className="block truncate text-sm leading-snug text-text-secondary">{t.artistName}</span>
              </span>
              <span className="text-[15px] text-text-secondary">{formatRating(t.rating)}</span>
            </Link>
          </li>
        ))}
      </ol>
      {picking && <TopTracksPicker onClose={() => setPicking(false)} />}
    </section>
  );
}
