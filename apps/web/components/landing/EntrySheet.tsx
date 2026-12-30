"use client";

import { useState } from "react";
import Link from "next/link";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { RatingInput } from "@/components/rating/RatingInput";
import { UserAvatar } from "@/components/social/UserAvatar";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { cn, formatDay, formatDurationMs, formatRating } from "@/lib/utils";
import type { Showcase, TryAlbum } from "@/lib/landing";

export type SheetTrack = { id: string; title: string; trackNumber: number; durationMs: number; rating: number | null };

const COLLAPSED_ROWS = 9;

export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function TrackRows({
  tracks,
  onRate,
  collapseAfter = COLLAPSED_ROWS,
  renderTitle,
}: {
  tracks: SheetTrack[];
  onRate?: (id: string, raw: number) => void;
  /** Rows shown before "Show all"; pass Infinity to always show every track. */
  collapseAfter?: number;
  /** Something other than plain text for the title, such as one with a play button. */
  renderTitle?: (track: SheetTrack, titleClassName: string) => React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? tracks : tracks.slice(0, collapseAfter);
  const hidden = tracks.length - visible.length;
  const top = Math.max(...tracks.map((t) => t.rating ?? 0));

  return (
    <div>
      <ol className="border-t border-border-default">
        {visible.map((t) => {
          const titleClassName = t.rating !== null && t.rating === top && top > 0 ? "text-accent-gold font-semibold" : "text-text-primary";
          return (
            <li
              key={t.id}
              className={cn(
                "grid sm:grid-cols-[2rem_minmax(0,1fr)_auto_3.5rem] items-center gap-x-3 min-h-11 border-b border-border-default",
                onRate ? "grid-cols-[2rem_minmax(0,1fr)]" : "grid-cols-[2rem_minmax(0,1fr)_auto]"
              )}
            >
              <span className={cn("font-mono text-xs text-text-secondary tabular-nums", onRate && !renderTitle && "pt-2.5 sm:pt-0")}>{String(t.trackNumber).padStart(2, "0")}</span>
              {renderTitle ? (
                renderTitle(t, titleClassName)
              ) : (
                <span className={cn("truncate text-[15px]", onRate && "pt-2.5 sm:pt-0", titleClassName)}>{t.title}</span>
              )}
              {onRate ? (
                // On phones the stars get their own line, so they can be big enough for a thumb.
                <RatingInput
                  label={`Your rating for ${t.title}`}
                  value={t.rating}
                  onChange={(raw) => onRate(t.id, raw)}
                  className="col-start-2 -ml-1 pb-1.5 sm:col-start-auto sm:ml-0 sm:pb-0"
                />
              ) : (
                <HalfStarRating value={t.rating} size="sm" />
              )}
              <span className="hidden sm:block font-mono text-xs text-text-secondary text-right tabular-nums">
                {formatDurationMs(t.durationMs)}
              </span>
            </li>
          );
        })}
      </ol>
      {(hidden > 0 || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-3 text-sm font-medium text-text-secondary hover:text-text-primary underline underline-offset-4 decoration-border-strong"
        >
          {expanded ? "Show fewer" : `Show all ${tracks.length} tracks`}
        </button>
      )}
    </div>
  );
}

export function ScoreBlock({ overall, trackAvg, rated, total, showStars = true }: { overall: number | null; trackAvg: number | null; rated: number; total: number; showStars?: boolean }) {
  return (
    <div className="flex flex-wrap items-end gap-x-10 gap-y-4 py-5">
      <div>
        <p className="text-xs font-medium text-text-secondary">Overall</p>
        <div className="flex items-baseline gap-3 mt-1">
          {overall !== null ? (
            <span className="font-display text-6xl font-extrabold leading-none tracking-[-0.03em] text-accent-gold tabular-nums">
              {formatRating(overall)}
            </span>
          ) : (
            <span className="text-2xl font-semibold leading-none text-text-secondary">Not yet</span>
          )}
          {showStars && overall !== null && <HalfStarRating value={overall} size="md" />}
        </div>
      </div>
      <div className="pb-1">
        <p className="text-xs font-medium text-text-secondary">Track average</p>
        <p className="mt-1 text-2xl font-bold text-text-primary tabular-nums leading-none">
          {trackAvg !== null ? (trackAvg / 2).toFixed(1) : <span className="text-text-secondary">Not yet</span>}
          <span className="ml-2 text-sm font-normal text-text-secondary">
            {rated} of {total} rated
          </span>
        </p>
      </div>
    </div>
  );
}

/** A real, published entry, read-only. */
export function ShowcaseSheet({ entry }: { entry: Showcase }) {
  const tracks: SheetTrack[] = entry.tracks.map((t) => ({ ...t, rating: t.rating }));
  const trackAvg = average(entry.tracks.map((t) => t.rating));
  const listened = entry.listenedAt ?? entry.publishedAt;

  return (
    <div>
      <div className="flex items-center gap-3">
        <UserAvatar user={entry.user} size="sm" />
        <p className="text-sm text-text-secondary">
          <Link href={`/user/${entry.user.username}`} className="font-semibold text-text-primary hover:underline underline-offset-4">
            {entry.user.displayName}
          </Link>
          {entry.user.isDayOne && (
            <span className="inline-block align-middle ml-1.5">
              <DayOneBadge size="sm" />
            </span>
          )}
          {listened && (
            <>
              {" "}listened{" "}
              {formatDay(listened)}
            </>
          )}
        </p>
      </div>

      <ScoreBlock overall={entry.overallRating} trackAvg={trackAvg} rated={entry.tracks.length} total={entry.album.totalTracks} />

      <TrackRows tracks={tracks} />

      {entry.reviewBody && (
        <blockquote className="mt-8 max-w-[62ch] text-lg leading-relaxed text-text-primary whitespace-pre-line line-clamp-6">
          {entry.reviewBody}
        </blockquote>
      )}

      <Link
        href={`/entry/${entry.entryId}`}
        className="mt-6 inline-flex text-sm font-semibold text-accent-gold hover:underline underline-offset-4"
      >
        Read the whole entry
      </Link>
    </div>
  );
}

/** A real album to try rating. Nothing is saved; the point is to feel the mechanic. */
export function TrySheet({ album }: { album: TryAlbum }) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [overall, setOverall] = useState<number | null>(null);

  const tracks: SheetTrack[] = album.tracks.map((t) => ({ ...t, rating: ratings[t.id] ?? null }));
  const rated = Object.values(ratings);
  const trackAvg = average(rated);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-text-secondary">Have a go. Nothing here is saved.</p>
        <div className="flex flex-wrap items-center gap-x-3">
          <span className="text-sm font-medium text-text-primary">Your overall</span>
          <RatingInput label="Your overall rating" value={overall} onChange={setOverall} size="album" />
        </div>
      </div>

      <ScoreBlock overall={overall} trackAvg={trackAvg} rated={rated.length} total={album.totalTracks} showStars={false} />

      <TrackRows tracks={tracks} onRate={(id, raw) => setRatings((r) => ({ ...r, [id]: raw }))} />

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link
          href="/register"
          className="inline-flex items-center h-12 px-6 rounded-sm bg-accent-gold text-text-inverse font-semibold hover:bg-accent-amber transition-colors"
        >
          {rated.length > 0 ? "Keep a log like this" : "Start your log"}
        </Link>
        {rated.length > 0 && (
          <p className="text-sm text-text-secondary">You’d have to rate it again after joining. Sorry.</p>
        )}
      </div>
    </div>
  );
}
