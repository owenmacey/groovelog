"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Heart, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/layout/PageShell";
import { UserAvatar } from "@/components/social/UserAvatar";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { ScoreBlock, average } from "@/components/landing/EntrySheet";
import { Button } from "@/components/ui/Button";
import { ShareCardButton } from "@/components/share/ShareCardDialog";
import { trpc } from "@/lib/trpc";
import { cn, formatCount, formatDay } from "@/lib/utils";
import { EntrySkeleton } from "./EntrySkeleton";
import { EntryTracklist } from "./EntryTracklist";
import { TrackGraph } from "./TrackGraph";

// ── Main component ────────────────────────────────────────────────────────────

export function EntryContent({ entryId }: { entryId: string }) {
  const router = useRouter();
  const { data: me } = trpc.auth.me.useQuery();

  const { data: entry, isLoading, error } = trpc.entry.getEntry.useQuery({ entryId });

  // Like state
  const [liked, setLiked] = useState<boolean | null>(null);
  const [likeCount, setLikeCount] = useState<number | null>(null);

  // Initialise local like state once the entry loads
  const resolvedLiked = liked ?? entry?.isLiked ?? false;
  const resolvedLikeCount = likeCount ?? entry?.likeCount ?? 0;

  const likeMutation = trpc.entry.like.useMutation({
    onMutate: () => {
      const wasLiked = resolvedLiked;
      setLiked(!wasLiked);
      setLikeCount(resolvedLikeCount + (wasLiked ? -1 : 1));
    },
    onError: () => {
      setLiked(entry?.isLiked ?? false);
      setLikeCount(entry?.likeCount ?? 0);
      toast.error("Failed to update like");
    },
  });

  // Delete state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const deleteMutation = trpc.entry.delete.useMutation({
    onSuccess: () => {
      toast.success("Entry deleted");
      router.push(`/album/${entry?.album.spotifyId ?? ""}`);
    },
    onError: (err) => toast.error(err.message),
  });

  if (isLoading) {
    return (
      <PageShell maxWidth="lg">
        <EntrySkeleton />
      </PageShell>
    );
  }

  if (error || !entry) {
    const missing = !error || error.data?.code === "NOT_FOUND";
    return (
      <PageShell maxWidth="lg">
        <div className="py-20">
          <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">
            {missing ? "This entry isn’t here." : "Couldn’t load this entry."}
          </h1>
          <p className="mt-3 text-text-secondary">
            {missing ? "It may have been deleted, or the link is wrong." : "Something went wrong on our side. Try again in a minute."}
          </p>
        </div>
      </PageShell>
    );
  }

  const isOwner = me?.id === entry.userId;
  const isPublished = entry.status === "published";
  const { album, user } = entry;
  const releaseYear = album.releaseDate?.slice(0, 4) ?? null;
  const rated = entry.tracks.flatMap((t) => (t.rating === null ? [] : [t.rating]));
  const listenedOn = entry.listenedAt ? formatDay(entry.listenedAt) : null;
  const loggedOn = isPublished && entry.publishedAt ? formatDay(entry.publishedAt) : null;
  const dates = [
    listenedOn && `Listened ${listenedOn}`,
    loggedOn && loggedOn !== listenedOn && `Logged ${loggedOn}`,
    !isPublished && "Draft, only you can see it",
  ].filter(Boolean);

  const action =
    "inline-flex h-10 items-center gap-2 rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong";

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {isPublished && (
        <button
          type="button"
          aria-pressed={resolvedLiked}
          aria-label={`Like this entry. ${resolvedLikeCount} ${resolvedLikeCount === 1 ? "like" : "likes"}`}
          onClick={() => {
            if (!me) {
              toast.error("Log in to like entries");
              return;
            }
            likeMutation.mutate({ entryId });
          }}
          disabled={likeMutation.isPending}
          className={cn(action, resolvedLiked && "text-accent-gold")}
        >
          <Heart className="h-4 w-4" fill={resolvedLiked ? "currentColor" : "none"} aria-hidden />
          {resolvedLikeCount > 0 ? <span className="tabular-nums">{formatCount(resolvedLikeCount)}</span> : "Like"}
        </button>
      )}
      {isPublished && <ShareCardButton entryId={entryId} albumTitle={album.title} className={action} />}
      {isOwner && (
        <Link href={`/album/${album.spotifyId}?log=1`} className={action}>
          <Pencil className="h-4 w-4" aria-hidden />
          Edit
        </Link>
      )}
      {isOwner && !showDeleteConfirm && (
        <button
          type="button"
          aria-label="Delete entry"
          onClick={() => setShowDeleteConfirm(true)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      )}
      {isOwner && showDeleteConfirm && (
        <div className="flex w-full flex-wrap items-center gap-2 pt-2">
          <p className="w-full text-sm text-text-secondary">Delete this entry and its track ratings?</p>
          <Button variant="danger" className="rounded-sm" loading={deleteMutation.isPending} onClick={() => deleteMutation.mutate({ entryId })}>
            Delete
          </Button>
          <Button variant="ghost" className="rounded-sm" onClick={() => setShowDeleteConfirm(false)}>
            Keep it
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <PageShell maxWidth="lg">
      <button
        type="button"
        onClick={() => {
          // Opened straight from a link there's nothing to go back to, so go to whose entry it is.
          if (window.history.length > 1) router.back();
          else router.push(`/user/${user.username}`);
        }}
        className="-ml-2 -mt-4 mb-3 inline-flex h-10 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back
      </button>

      <article className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-x-5 pb-16 md:grid-cols-[17rem_minmax(0,1fr)] md:gap-x-14 lg:grid-cols-[22rem_minmax(0,1fr)_13rem] lg:gap-x-10">
        <div className="md:sticky md:top-20 md:row-span-2">
          <Link href={`/album/${album.spotifyId}`} className="block aspect-square bg-bg-elevated">
            {album.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={album.coverUrl} alt={`${album.title} cover`} className="h-full w-full object-cover" />
            )}
          </Link>
          <div className="mt-5 hidden md:block">{actions}</div>
        </div>

        <header className="min-w-0 self-end md:self-start">
          <h1 className="break-words font-display text-2xl font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-4xl lg:text-5xl">
            <Link href={`/album/${album.spotifyId}`} className="underline-offset-4 hover:underline">
              {album.title}
            </Link>
          </h1>
          <p className="mt-2 text-text-secondary md:text-lg">
            <Link href={`/artist/${album.artist.spotifyId}`} className="font-medium text-text-primary underline-offset-4 hover:underline">
              {album.artist.name}
            </Link>
            {releaseYear && <>, {releaseYear}</>}
          </p>
        </header>

        <TrackGraph tracks={entry.tracks} className="hidden lg:block" />

        <div className="col-span-2 mt-6 min-w-0 md:col-span-1 md:col-start-2 lg:col-span-2">
          <div className="flex items-center gap-3">
            <Link href={`/user/${user.username}`} tabIndex={-1} aria-hidden="true">
              <UserAvatar user={user} size="md" />
            </Link>
            <div className="min-w-0 text-sm">
              <p className="flex items-center gap-1.5">
                <Link href={`/user/${user.username}`} className="truncate text-[15px] font-semibold text-text-primary underline-offset-4 hover:underline">
                  {user.displayName}
                </Link>
                {user.isDayOne && <DayOneBadge />}
              </p>
              <p className="text-text-secondary">{dates.join(" · ")}</p>
            </div>
          </div>

          <div className="mt-3">
            <ScoreBlock overall={entry.overallRating} trackAvg={average(rated)} rated={rated.length} total={entry.tracks.length} />
          </div>

          <TrackGraph tracks={entry.tracks} className="mb-6 mt-1 lg:hidden" />

          <div className="md:hidden">{actions}</div>

          {entry.reviewBody && (
            <section aria-label="Review" className="mt-8 md:mt-6">
              <p className="max-w-[62ch] whitespace-pre-line break-words text-[17px] leading-[1.7] text-text-primary">{entry.reviewBody}</p>
            </section>
          )}

          {entry.tracks.length > 0 && (
            <section className="mt-10">
              <h2 className="mb-3 font-display text-xl font-bold tracking-[-0.01em]">Track by track</h2>
              <EntryTracklist tracks={entry.tracks} />
            </section>
          )}
        </div>
      </article>
    </PageShell>
  );
}
