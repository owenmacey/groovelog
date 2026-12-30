"use client";

import { useRef, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { ScoreBlock, average } from "@/components/landing/EntrySheet";
import { RatingInput } from "@/components/rating/RatingInput";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { AutoSaveIndicator, type SaveStatus } from "./AutoSaveIndicator";
import { FavouriteSelect } from "./FavouriteSelect";
import { SnippetPlayer, useSnippetPlayer } from "./SnippetPlayer";
import { TrackRatingsList, type TrackItem } from "./TrackRatingsList";

export type EntryData = NonNullable<inferRouterOutputs<AppRouter>["entry"]["getOrCreateDraft"]>;

const MAX_REVIEW = 2000;
const AUTOSAVE_MS = 1000;
const field =
  "rounded-sm border border-border-default bg-bg-elevated text-[16px] text-text-primary transition-colors sm:text-[15px] hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold";

const messageFrom = (err: unknown) => (err instanceof Error && err.message ? err.message : "That didn’t save. Try again in a minute.");

/**
 * Where a member logs an album: overall rating, tracks, a few words and the day they listened.
 * Sits inside the album page, which already shows the cover and title. Everything saves as they go.
 */
export function EntryEditor({
  entry,
  albumTracks,
  onClose,
  onPublished,
}: {
  entry: EntryData;
  albumTracks: TrackItem[];
  /** Called once everything is saved, or after the entry is unpublished or deleted. */
  onClose: () => void;
  onPublished: () => void;
}) {
  const isPublished = entry.status === "published";

  const [details, setDetails] = useState({
    overallRating: entry.overallRating,
    reviewBody: entry.reviewBody ?? "",
    listenedAt: entry.listenedAt ?? "",
    favourite: entry.favouriteTrack?.spotifyId ?? null,
  });
  const [trackRatings, setTrackRatings] = useState(
    () => new Map(entry.trackRatings.map((r) => [r.track.spotifyId, r.rating]))
  );
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"close" | "publish" | "unpublish" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const player = useSnippetPlayer();

  const updateDraft = trpc.entry.updateDraft.useMutation();
  const rateTrack = trpc.entry.rateTrack.useMutation();
  const publish = trpc.entry.publish.useMutation();
  const unpublish = trpc.entry.unpublish.useMutation();
  const deleteEntry = trpc.entry.delete.useMutation();

  // Saves run one at a time, in order, so a slow one can't undo a later change.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(details);
  const unsaved = useRef(false);
  const failed = useRef(false);
  const savedTracks = useRef(new Map(trackRatings));

  function enqueue(save: () => Promise<unknown>, onFail?: () => void) {
    waiting.current += 1;
    setStatus("saving");
    queue.current = queue.current.then(async () => {
      try {
        await save();
        setError(null);
        if (waiting.current === 1 && !unsaved.current) setStatus("saved");
      } catch (err) {
        onFail?.();
        failed.current = true;
        setError(messageFrom(err));
        setStatus("error");
      } finally {
        waiting.current -= 1;
      }
    });
  }

  function saveDetails() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!unsaved.current) return;
    unsaved.current = false;
    const v = latest.current;
    enqueue(
      () =>
        updateDraft.mutateAsync({
          entryId: entry.id,
          overallRating: v.overallRating,
          reviewBody: v.reviewBody.trim() || null,
          listenedAt: v.listenedAt || null,
          favouriteTrackSpotifyId: v.favourite,
        }),
      () => (unsaved.current = true)
    );
  }

  function change(patch: Partial<typeof details>) {
    latest.current = { ...latest.current, ...patch };
    setDetails(latest.current);
    unsaved.current = true;
    setStatus("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(saveDetails, AUTOSAVE_MS);
  }

  function rate(trackSpotifyId: string, rating: number) {
    const put = (map: Map<string, number>, value: number) => {
      const next = new Map(map);
      if (value === 0) next.delete(trackSpotifyId);
      else next.set(trackSpotifyId, value);
      return next;
    };
    setTrackRatings((prev) => put(prev, rating));
    enqueue(
      async () => {
        await rateTrack.mutateAsync({ entryId: entry.id, trackSpotifyId, rating });
        savedTracks.current = put(savedTracks.current, rating);
      },
      () => setTrackRatings((prev) => put(prev, savedTracks.current.get(trackSpotifyId) ?? 0))
    );
  }

  /** Waits for every change to reach the server. False if any of them failed, so they can see what went wrong. */
  async function saveAll(): Promise<boolean> {
    failed.current = false;
    saveDetails();
    await queue.current;
    return !failed.current;
  }

  async function run(what: NonNullable<typeof busy>, action: () => Promise<unknown>) {
    setBusy(what);
    try {
      await action();
    } catch (err) {
      setError(messageFrom(err));
    } finally {
      setBusy(null);
    }
  }

  const close = () =>
    run("close", async () => {
      if (!(await saveAll())) return;
      const v = latest.current;
      // Opening an album and changing your mind shouldn't leave an empty draft behind.
      const isEmpty = v.overallRating === null && !v.reviewBody.trim() && !v.listenedAt && !v.favourite && savedTracks.current.size === 0;
      if (!isPublished && isEmpty) await deleteEntry.mutateAsync({ entryId: entry.id });
      onClose();
    });

  const rated = Array.from(trackRatings.values());
  const left = MAX_REVIEW - details.reviewBody.length;
  // en-CA writes dates as YYYY-MM-DD, in the member's own time zone.
  const today = new Date().toLocaleDateString("en-CA");

  return (
    <section aria-labelledby="entry-editor-title" className="mt-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="entry-editor-title" className="font-display text-2xl font-bold tracking-[-0.02em]">
          {isPublished ? "Edit your entry" : "Log this album"}
        </h2>
        <AutoSaveIndicator status={status} />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border-default pt-5">
        <div>
          <h3 className="text-[15px] font-semibold text-text-primary">Your overall rating</h3>
          <p className="mt-0.5 text-sm text-text-secondary">Your verdict on the whole album, separate from the tracks.</p>
        </div>
        <RatingInput label="Your overall rating" value={details.overallRating} onChange={(raw) => change({ overallRating: raw })} size="album" />
      </div>
      <ScoreBlock
        overall={details.overallRating}
        trackAvg={average(rated)}
        rated={rated.length}
        total={albumTracks.length}
        showStars={false}
      />

      {albumTracks.length > 0 && (
        <>
          <h3 className="mb-3 mt-3 text-[15px] font-semibold text-text-primary">
            Track by track <span className="font-normal text-text-secondary">if you like</span>
          </h3>
          <TrackRatingsList
            tracks={albumTracks}
            ratings={trackRatings}
            onRate={rate}
            onPlay={player.press}
            openId={player.track?.spotifyId ?? null}
            playingId={player.isPlaying ? (player.track?.spotifyId ?? null) : null}
          />
          <FavouriteSelect tracks={albumTracks} value={details.favourite} onChange={(favourite) => change({ favourite })} className="mt-9" />
        </>
      )}

      <label className="mt-9 flex flex-col gap-2">
        <span className="text-[15px] font-semibold text-text-primary">
          A few words <span className="font-normal text-text-secondary">if you like</span>
        </span>
        <textarea
          value={details.reviewBody}
          onChange={(e) => change({ reviewBody: e.target.value })}
          maxLength={MAX_REVIEW}
          rows={6}
          className={`${field} w-full resize-y px-3 py-2.5 leading-relaxed`}
        />
        {left <= 200 && <span className="text-sm text-text-secondary">{left} characters left</span>}
      </label>

      <label className="mt-7 flex w-fit flex-col gap-2">
        <span className="text-[15px] font-semibold text-text-primary">
          When you listened <span className="font-normal text-text-secondary">if you remember</span>
        </span>
        <input
          type="date"
          value={details.listenedAt}
          max={today}
          onChange={(e) => change({ listenedAt: e.target.value })}
          className={`${field} h-11 w-44 px-3 [color-scheme:dark]`}
        />
      </label>

      <div className="mt-9 text-sm">
        {confirmDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full text-text-secondary">Delete this entry and its track ratings?</p>
            <Button
              variant="danger"
              className="h-10 rounded-sm"
              loading={busy === "delete"}
              onClick={() =>
                run("delete", async () => {
                  if (timer.current) clearTimeout(timer.current);
                  await queue.current;
                  await deleteEntry.mutateAsync({ entryId: entry.id });
                  onClose();
                })
              }
            >
              Delete
            </Button>
            <Button variant="ghost" className="h-10 rounded-sm" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
          </div>
        ) : (
          <div className="-ml-4 flex flex-wrap">
            {isPublished && (
              <Button
                variant="ghost"
                className="h-10 rounded-sm"
                loading={busy === "unpublish"}
                onClick={() =>
                  run("unpublish", async () => {
                    if (!(await saveAll())) return;
                    await unpublish.mutateAsync({ entryId: entry.id });
                    onClose();
                  })
                }
              >
                Move back to drafts
              </Button>
            )}
            <Button variant="ghost" className="h-10 rounded-sm" onClick={() => setConfirmDelete(true)}>
              {isPublished ? "Delete entry" : "Delete draft"}
            </Button>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-20 mt-6 border-t border-border-default bg-bg-base py-4">
        <SnippetPlayer {...player} />
        {error && (
          <p role="alert" className="mb-3 text-sm text-error">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="text-sm text-text-secondary">
            {isPublished
              ? "Changes save as you go."
              : details.overallRating === null
                ? "Give the album an overall rating to publish it."
                : "It goes on your profile when you publish."}
          </p>
          <div className="flex gap-2">
            <Button
              variant={isPublished ? "primary" : "secondary"}
              className="h-11 rounded-sm px-5 font-semibold"
              loading={busy === "close"}
              disabled={busy !== null}
              onClick={() => void close()}
            >
              {isPublished ? "Done" : "Close"}
            </Button>
            {!isPublished && (
              <Button
                className="h-11 rounded-sm px-6 font-semibold"
                loading={busy === "publish"}
                disabled={details.overallRating === null || busy !== null}
                onClick={() =>
                  run("publish", async () => {
                    if (!(await saveAll())) return;
                    await publish.mutateAsync({ entryId: entry.id });
                    onPublished();
                  })
                }
              >
                Publish
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
