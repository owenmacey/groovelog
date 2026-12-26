"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { formatRating } from "@/lib/utils";

type Draft = inferRouterOutputs<AppRouter>["entry"]["listDrafts"][number];

export function DraftsContent() {
  const drafts = trpc.entry.listDrafts.useQuery();

  return (
    <div className="pt-2 sm:pt-4">
      <h1 className="font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">Drafts</h1>
      {drafts.isLoading ? (
        <div role="status" aria-label="Loading drafts" className="skeleton mt-8 h-64 w-full rounded-sm" />
      ) : !drafts.data ? (
        <div className="mt-6">
          <p className="text-text-secondary">Your drafts didn’t load. Try again in a minute.</p>
          <Button variant="secondary" className="mt-5 h-11 rounded-sm font-semibold" onClick={() => void drafts.refetch()}>
            Try again
          </Button>
        </div>
      ) : drafts.data.length === 0 ? (
        <div className="mt-6">
          <p className="max-w-[52ch] text-lg text-text-primary">
            Nothing half-finished. When you start an album and don’t publish it, it’s saved here.
          </p>
          <Link
            href="/search"
            className="mt-6 inline-flex h-11 items-center rounded-sm bg-accent-gold px-5 text-[15px] font-semibold text-text-inverse transition-colors hover:bg-accent-amber"
          >
            Pick an album
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-3 text-text-secondary">Only you can see these. Finish one to add it to your log.</p>
          <ul className="mt-8 divide-y divide-border-default border-y border-border-default">
            {drafts.data.map((d) => (
              <DraftRow key={d.id} draft={d} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** What's in it so far: "4 stars overall, 7 of 12 tracks rated, review started" */
function progress(d: Draft): string {
  const parts: string[] = [];
  if (d.overallRating !== null) parts.push(`${formatRating(d.overallRating)} ${d.overallRating === 2 ? "star" : "stars"} overall`);
  if (d.tracksRated > 0) parts.push(`${d.tracksRated} of ${Math.max(d.album.totalTracks ?? 0, d.tracksRated)} tracks rated`);
  if (d.favouriteTrackId) parts.push("favourite song picked");
  if (d.reviewBody?.trim()) parts.push("review started");
  const text = parts.join(", ") || "nothing filled in yet";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function DraftRow({ draft }: { draft: Draft }) {
  const utils = trpc.useUtils();
  const [asking, setAsking] = useState(false);
  const remove = trpc.entry.delete.useMutation({
    onSuccess: () => {
      utils.entry.listDrafts.setData(undefined, (old) => old?.filter((d) => d.id !== draft.id));
      void utils.entry.invalidate();
      toast.success("Draft deleted");
    },
    onError: () => toast.error("That didn’t delete. Try again in a minute."),
  });
  const { album } = draft;
  const quiet =
    "-ml-2 h-11 rounded-sm px-2 text-sm font-medium text-text-secondary underline-offset-4 transition-colors hover:text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold disabled:opacity-60";

  return (
    <li className="group relative grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 py-5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-x-6 sm:py-6">
      <div className="aspect-square self-start bg-bg-elevated">
        {album.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={album.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0">
        <h2 className="text-base font-semibold leading-snug sm:text-lg">
          {/* The link covers the whole row; the delete buttons sit above it. */}
          <Link href={`/album/${album.spotifyId}?log=1`} className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
            <span className="sr-only">Carry on with </span>
            {album.title}
          </Link>
        </h2>
        <p className="text-[15px] text-text-secondary">{album.artist.name}</p>
        <p className="mt-2 text-[15px] text-text-primary">{progress(draft)}</p>
        <div className="relative mt-1 flex min-h-11 flex-wrap items-center gap-x-4 text-sm text-text-secondary">
          {asking ? (
            <>
              <span>Delete this draft?</span>
              <button key="confirm" type="button" autoFocus disabled={remove.isPending} onClick={() => remove.mutate({ entryId: draft.id })} className={`${quiet} !text-text-primary`}>
                {remove.isPending ? "Deleting…" : "Delete"}
              </button>
              <button type="button" disabled={remove.isPending} onClick={() => setAsking(false)} className={quiet}>
                Keep it
              </button>
            </>
          ) : (
            <>
              <span className="pointer-events-none">Edited {formatDistanceToNow(draft.updatedAt, { addSuffix: true }).replace(/^about /, "")}</span>
              <button key="ask" type="button" onClick={() => setAsking(true)} aria-label={`Delete the draft of ${album.title}`} className={quiet}>
                Delete
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
