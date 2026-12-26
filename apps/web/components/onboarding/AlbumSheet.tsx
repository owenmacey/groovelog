"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { RatingInput } from "@/components/rating/RatingInput";
import { ScoreBlock, TrackRows, average } from "@/components/landing/EntrySheet";
import type { SheetTrack } from "@/components/landing/EntrySheet";
import { FavouriteSelect } from "@/components/entry/FavouriteSelect";
import { Button } from "@/components/ui/Button";
import { formatRating } from "@/lib/utils";
import { ShareCardButton } from "@/components/share/ShareCardDialog";
import type { WallAlbum } from "./types";

/**
 * An album opened from the wall, over the wall rather than on a new page.
 * Ratings stay local until "Save to my log", which creates the entry, saves
 * each track rating and the separate overall rating, then publishes it.
 */
export function AlbumSheet({
  album,
  loggedEntryId,
  isFirst,
  profileHref,
  onClose,
  onLogged,
  onFinish,
}: {
  album: WallAlbum;
  loggedEntryId: string | null;
  isFirst: boolean;
  profileHref: string;
  onClose: () => void;
  onLogged: (entryId: string) => void;
  onFinish: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const details = trpc.catalog.getAlbum.useQuery({ spotifyId: album.spotifyId }, { staleTime: 5 * 60_000 });

  const [trackRatings, setTrackRatings] = useState<Record<string, number>>({});
  const [overall, setOverall] = useState<number | null>(null);
  const [favourite, setFavourite] = useState<string | null>(null);
  const [review, setReview] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(loggedEntryId);
  const [savedFirst] = useState(isFirst);
  const [alreadyLogged] = useState(loggedEntryId !== null);

  const getOrCreateDraft = trpc.entry.getOrCreateDraft.useMutation();
  const rateTrack = trpc.entry.rateTrack.useMutation();
  const updateDraft = trpc.entry.updateDraft.useMutation();
  const publish = trpc.entry.publish.useMutation();

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus the sheet, lock page scroll behind it, close on Escape.
  useEffect(() => {
    panelRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const tracks: SheetTrack[] = (details.data?.tracks ?? []).map(({ track }) => ({
    id: track.spotifyId,
    title: track.title,
    trackNumber: track.trackNumber ?? 0,
    durationMs: track.durationMs ?? 0,
    rating: trackRatings[track.spotifyId] ?? null,
  }));
  const rated = Object.values(trackRatings);
  const canSave = overall !== null;
  const year = album.year ?? details.data?.album.releaseDate?.slice(0, 4) ?? null;

  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    setError(null);
    try {
      const entry = await getOrCreateDraft.mutateAsync({ albumSpotifyId: album.spotifyId });
      await Promise.all(
        Object.entries(trackRatings).map(([trackSpotifyId, rating]) =>
          rateTrack.mutateAsync({ entryId: entry.id, trackSpotifyId, rating })
        )
      );
      const body = review.trim();
      await updateDraft.mutateAsync({
        entryId: entry.id,
        overallRating: overall,
        // Left out when blank: they may have started a draft of this album before, and blanks would erase it.
        reviewBody: body || undefined,
        favouriteTrackSpotifyId: favourite ?? undefined,
      });
      await publish.mutateAsync({ entryId: entry.id });
      setSavedEntryId(entry.id);
      onLogged(entry.id);
      panelRef.current?.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "That didn’t save. Try again in a minute.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="album-sheet-title">
      <button type="button" aria-label="Close" onClick={onClose} className="sheet-backdrop absolute inset-0 cursor-default bg-[rgba(13,12,10,0.75)]" tabIndex={-1} />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-panel relative flex h-full w-full flex-col overflow-y-auto border-l border-border-default bg-bg-surface focus:outline-none sm:max-w-[40rem]"
      >
        <div className="flex items-start gap-4 p-5 sm:gap-5 sm:p-8">
          <div className="relative aspect-square w-24 shrink-0 overflow-hidden bg-bg-elevated sm:w-32">
            <Image src={album.coverUrl} alt="" fill sizes="128px" className="object-cover" />
          </div>
          <div className="min-w-0 flex-1 pt-1">
            <h2 id="album-sheet-title" className="font-display text-2xl font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-3xl">
              {album.title}
            </h2>
            <p className="mt-1 text-[15px] text-text-secondary">
              {album.artist}
              {year && <span className="font-mono text-sm"> · {year}</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 -mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {savedEntryId ? (
          <SavedState
            first={savedFirst}
            already={alreadyLogged}
            overall={overall}
            rated={rated.length}
            total={tracks.length}
            entryId={savedEntryId}
            albumTitle={album.title}
            profileHref={profileHref}
            onPickAnother={onClose}
            onFinish={onFinish}
          />
        ) : (
          <>
            <div className="flex-1 px-5 pb-8 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border-default pt-5">
                <div>
                  <p className="text-[15px] font-semibold text-text-primary">Your overall rating</p>
                  <p className="mt-0.5 text-sm text-text-secondary">Your verdict on the whole album, separate from the tracks.</p>
                </div>
                <RatingInput label="Your overall rating" value={overall} onChange={setOverall} size="album" />
              </div>

              {details.isLoading ? (
                <div className="mt-6 space-y-px" aria-label="Loading tracks">
                  {Array.from({ length: 8 }, (_, i) => (
                    <div key={i} className="h-11 animate-pulse bg-bg-elevated/60" />
                  ))}
                </div>
              ) : details.isError ? (
                <p className="mt-6 text-sm text-error">Couldn’t load the tracks for this one. Close it and try another.</p>
              ) : (
                <>
                  <ScoreBlock overall={overall} trackAvg={average(rated)} rated={rated.length} total={tracks.length} showStars={false} />
                  <TrackRows
                    tracks={tracks}
                    collapseAfter={Infinity}
                    onRate={(id, raw) => setTrackRatings((r) => ({ ...r, [id]: raw }))}
                  />
                  <FavouriteSelect
                    tracks={tracks.map((t) => ({ spotifyId: t.id, title: t.title }))}
                    value={favourite}
                    onChange={setFavourite}
                    className="mt-8"
                  />
                </>
              )}

              <label className="mt-8 flex flex-col gap-1.5">
                <span className="text-[15px] font-semibold text-text-primary">
                  A few words <span className="font-normal text-text-secondary">if you like</span>
                </span>
                <textarea
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                  maxLength={2000}
                  rows={4}
                  className="w-full resize-y rounded-sm border border-border-default bg-bg-elevated px-3 py-2.5 text-[16px] leading-relaxed text-text-primary sm:text-[15px] placeholder:text-text-secondary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
                />
              </label>
            </div>

            <div className="sticky bottom-0 border-t border-border-default bg-bg-surface px-5 py-4 sm:px-8">
              {error && (
                <p role="alert" className="mb-3 text-sm text-error">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="text-sm text-text-secondary">
                  {canSave ? "It goes on your profile when you save." : "Give the album an overall rating to save it."}
                </p>
                <Button size="lg" className="rounded-sm" onClick={save} disabled={!canSave} loading={saving}>
                  Save to my log
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SavedState({
  first,
  already,
  overall,
  rated,
  total,
  entryId,
  albumTitle,
  profileHref,
  onPickAnother,
  onFinish,
}: {
  first: boolean;
  /** It was in their log before they opened it. */
  already: boolean;
  overall: number | null;
  rated: number;
  total: number;
  entryId: string;
  albumTitle: string;
  profileHref: string;
  onPickAnother: () => void;
  onFinish: () => void;
}) {
  return (
    <div className="border-t border-border-default px-5 py-8 sm:px-8">
      <p className="font-display text-3xl font-bold leading-tight tracking-[-0.02em] text-text-primary">
        {already ? "This one’s already in your log." : first ? "That’s your first entry." : "Saved to your log."}
      </p>
      {(overall !== null || rated > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-text-secondary">
          {overall !== null && (
            <span className="inline-flex items-center gap-2">
              <HalfStarRating value={overall} size="md" />
              <span className="font-mono text-sm text-accent-gold">{formatRating(overall)}</span>
            </span>
          )}
          {rated > 0 && total > 0 && (
            <span>
              {rated} of {total} tracks rated
            </span>
          )}
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <ShareCardButton
          entryId={entryId}
          albumTitle={albumTitle}
          className="inline-flex h-11 items-center gap-2 rounded-sm bg-accent-gold px-6 text-base font-semibold text-text-inverse transition-colors hover:bg-accent-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface"
        >
          Share this rating
        </ShareCardButton>
        <button
          type="button"
          onClick={onPickAnother}
          className="inline-flex h-11 items-center rounded-sm border border-border-default bg-bg-elevated px-6 text-base font-medium text-text-primary transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
        >
          Rate another
        </button>
      </div>
      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <a
          href={profileHref}
          onClick={(e) => {
            e.preventDefault();
            onFinish();
          }}
          className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary"
        >
          Next: invite friends
        </a>
        <Link href={`/entry/${entryId}`} className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
          See the entry
        </Link>
      </div>

    </div>
  );
}
