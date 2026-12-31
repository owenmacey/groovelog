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
import { SnippetPlayer, useSnippetPlayer } from "@/components/entry/SnippetPlayer";
import { SongButton } from "@/components/entry/SongButton";
import { isSpotifyId } from "@/lib/spotify-id";
import { Button } from "@/components/ui/Button";
import { formatRating } from "@/lib/utils";
import { ShareCardButton } from "@/components/share/ShareCardDialog";
import type { WallAlbum } from "./types";

/**
 * An album opened from the wall, over the wall rather than on a new page.
 * Ratings stay local until they save. "Save to my log" creates the entry, saves each track
 * rating and the separate overall rating, then publishes it. "Save as draft" stops before
 * publishing. An album they've already started opens with what they had.
 */
export function AlbumSheet({
  album,
  loggedEntryId,
  draftEntryId,
  isFirst,
  profileHref,
  onClose,
  onLogged,
  onDrafted,
  onFinish,
}: {
  album: WallAlbum;
  loggedEntryId: string | null;
  draftEntryId: string | null;
  isFirst: boolean;
  profileHref: string;
  onClose: () => void;
  onLogged: (entryId: string) => void;
  onDrafted: (entryId: string) => void;
  onFinish: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const details = trpc.catalog.getAlbum.useQuery({ spotifyId: album.spotifyId }, { staleTime: 5 * 60_000 });

  const [trackRatings, setTrackRatings] = useState<Record<string, number>>({});
  const [overall, setOverall] = useState<number | null>(null);
  const [favourite, setFavourite] = useState<string | null>(null);
  const [review, setReview] = useState("");
  const [saving, setSaving] = useState<"log" | "draft" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(loggedEntryId);
  const [savedFirst] = useState(isFirst);
  const [alreadyLogged, setAlreadyLogged] = useState(loggedEntryId !== null);
  const [savedAsDraft, setSavedAsDraft] = useState(false);

  // Fixed when it opens: saving a draft tells the wall about it, which shouldn't reload the form.
  const [startedId] = useState(loggedEntryId === null ? draftEntryId : null);
  const started = trpc.entry.getEntry.useQuery(
    { entryId: startedId ?? "" },
    { enabled: startedId !== null, gcTime: 0, retry: 1, refetchOnWindowFocus: false }
  );
  const [filledIn, setFilledIn] = useState(false);
  useEffect(() => {
    if (!started.data || filledIn) return;
    setTrackRatings(Object.fromEntries(started.data.trackRatings.map((r) => [r.track.spotifyId, r.rating])));
    setOverall(started.data.overallRating);
    setReview(started.data.reviewBody ?? "");
    setFavourite(started.data.favouriteTrack?.spotifyId ?? null);
    setFilledIn(true);
  }, [started.data, filledIn]);
  // A draft deleted in the meantime is no reason to stop: start again from blank.
  const draftGone = started.error?.data?.code === "NOT_FOUND";
  const draftReady = startedId === null || filledIn || draftGone;

  const player = useSnippetPlayer();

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
  const canSave = overall !== null && draftReady;
  const canDraft = draftReady && (overall !== null || rated.length > 0 || review.trim() !== "" || favourite !== null);
  const year = album.year ?? details.data?.album.releaseDate?.slice(0, 4) ?? null;

  async function save(as: "log" | "draft") {
    if (saving || !(as === "log" ? canSave : canDraft)) return;
    setSaving(as);
    setError(null);
    player.close();
    try {
      const entry = await getOrCreateDraft.mutateAsync({ albumSpotifyId: album.spotifyId });
      if (entry.status === "published") {
        // Logged somewhere else since the wall loaded. Leave that entry alone.
        setAlreadyLogged(true);
        setSavedEntryId(entry.id);
        onLogged(entry.id);
        return;
      }
      await Promise.all(
        Object.entries(trackRatings).map(([trackSpotifyId, rating]) =>
          rateTrack.mutateAsync({ entryId: entry.id, trackSpotifyId, rating })
        )
      );
      const body = review.trim();
      await updateDraft.mutateAsync({
        entryId: entry.id,
        overallRating: overall ?? (filledIn ? null : undefined),
        // A blank only erases something if they were shown it and cleared it. Otherwise it's left out,
        // in case there's a draft of this album the wall didn't know about.
        reviewBody: body || (filledIn ? null : undefined),
        favouriteTrackSpotifyId: favourite ?? (filledIn ? null : undefined),
      });
      if (as === "log") await publish.mutateAsync({ entryId: entry.id });
      setSavedAsDraft(as === "draft");
      setSavedEntryId(entry.id);
      if (as === "log") onLogged(entry.id);
      else onDrafted(entry.id);
      panelRef.current?.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "That didn’t save. Try again in a minute.");
    } finally {
      setSaving(null);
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
            draft={savedAsDraft}
            overall={alreadyLogged ? null : overall}
            rated={alreadyLogged ? 0 : rated.length}
            total={tracks.length}
            entryId={savedEntryId}
            albumTitle={album.title}
            profileHref={profileHref}
            onPickAnother={onClose}
            onFinish={onFinish}
          />
        ) : !draftReady ? (
          <div className="border-t border-border-default px-5 py-6 sm:px-8">
            {started.isError ? (
              <p className="text-text-secondary">Your draft of this one didn’t load. Close it and try again in a minute.</p>
            ) : (
              <div role="status" aria-label="Loading your draft" className="skeleton h-60 w-full rounded-sm" />
            )}
          </div>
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
                    renderTitle={(t, titleClassName) => (
                      <SongButton
                        title={t.title}
                        titleClassName={titleClassName}
                        className="-ml-3 w-[calc(100%+0.75rem)]"
                        isPlaying={player.isPlaying && player.track?.spotifyId === t.id}
                        isOpen={player.track?.spotifyId === t.id}
                        onPress={isSpotifyId(t.id) ? () => player.press({ spotifyId: t.id, title: t.title }) : undefined}
                      />
                    )}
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
              <SnippetPlayer {...player} />
              {error && (
                <p role="alert" className="mb-3 text-sm text-error">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="text-sm text-text-secondary">
                  {canSave ? "It goes on your profile when you save it to your log." : "Give the album an overall rating to log it, or save a draft for later."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="lg" className="rounded-sm px-5" onClick={() => void save("draft")} disabled={!canDraft || saving !== null} loading={saving === "draft"}>
                    Save as draft
                  </Button>
                  <Button size="lg" className="rounded-sm px-5" onClick={() => void save("log")} disabled={!canSave || saving !== null} loading={saving === "log"}>
                    Save to my log
                  </Button>
                </div>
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
  draft,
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
  draft: boolean;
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
        {draft ? "Saved to your drafts." : already ? "This one’s already in your log." : first ? "That’s your first entry." : "Saved to your log."}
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

      {draft && <p className="mt-3 text-[15px] text-text-secondary">Only you can see it. Finish it here, or from Drafts in the menu.</p>}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {!draft && (
          <ShareCardButton
            entryId={entryId}
            albumTitle={albumTitle}
            className="inline-flex h-11 items-center gap-2 rounded-sm bg-accent-gold px-6 text-base font-semibold text-text-inverse transition-colors hover:bg-accent-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface"
          >
            Share this rating
          </ShareCardButton>
        )}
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
        <Link href={draft ? "/drafts" : `/entry/${entryId}`} className="font-semibold text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
          {draft ? "See your drafts" : "See the entry"}
        </Link>
      </div>

    </div>
  );
}
