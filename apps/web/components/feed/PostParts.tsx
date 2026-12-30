"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Heart, MessageCircle, Send } from "lucide-react";
import type { useLike } from "@/components/entry/useLike";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { ShareCardButton } from "@/components/share/ShareCardDialog";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { UserAvatar } from "@/components/social/UserAvatar";
import { cn, formatCount, formatRating } from "@/lib/utils";

/* The pieces every feed post is made of, whether it holds one album or several. */

type PostUser = { username: string; displayName: string; avatarUrl: string | null; isDayOne: boolean };
type Like = ReturnType<typeof useLike>;

/** Who posted and when. */
export function PostHeader({ user, publishedAt, children }: { user: PostUser; publishedAt: Date | null; /** Goes under the name, as in "Logged 6 albums". */ children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-text-secondary">
      <Link href={`/user/${user.username}`} tabIndex={-1} aria-hidden className="shrink-0">
        <UserAvatar user={user} size="md" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <Link href={`/user/${user.username}`} className="truncate text-base font-semibold text-text-primary underline-offset-4 hover:underline">
            {user.displayName}
          </Link>
          {user.isDayOne && <DayOneBadge />}
        </p>
        {children && <p className="text-sm">{children}</p>}
      </div>
      {publishedAt && (
        <time dateTime={publishedAt.toISOString()} className="shrink-0 text-sm">
          {formatDistanceToNow(publishedAt, { addSuffix: true }).replace(/^about /, "")}
        </time>
      )}
    </div>
  );
}

/** How long a tap waits to see whether a second one follows. */
const DOUBLE_TAP_MS = 260;

/** A square cover. Tap to open the entry, double-tap to like it. */
export function PostCover({ entryId, label, coverUrl, like }: { entryId: string; label: string; coverUrl: string | null; like: Like }) {
  const href = `/entry/${entryId}`;
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  /** Goes up with each double tap, so the heart plays again. */
  const [hearts, setHearts] = useState(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Link
      href={href}
      aria-label={label}
      onClick={(e) => {
        // Enter on a keyboard (detail 0) and opening in a new tab work as on any link.
        if (e.detail === 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (timer.current) {
          clearTimeout(timer.current);
          timer.current = undefined;
          // A double tap only ever likes. Taking it back is the heart button's job.
          if (!like.liked) like.toggle();
          if (like.canLike) setHearts((n) => n + 1);
          return;
        }
        timer.current = setTimeout(() => {
          timer.current = undefined;
          router.push(href);
        }, DOUBLE_TAP_MS);
      }}
      className="relative block aspect-square touch-manipulation select-none bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
    >
      {coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
      )}
      {hearts > 0 && (
        <span key={hearts} aria-hidden className="like-pop pointer-events-none absolute inset-0 flex items-center justify-center text-accent-gold">
          <Heart className="h-24 w-24" fill="currentColor" strokeWidth={0} />
        </span>
      )}
    </Link>
  );
}

const ICON_BUTTON =
  "inline-flex h-12 min-w-12 items-center justify-center gap-1.5 rounded-sm px-2.5 text-[15px] font-semibold text-text-primary transition-colors hover:text-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold";

/** Like, comment and share, for one entry. */
export function PostActions({ entryId, albumTitle, by, commentCount, like }: { entryId: string; albumTitle: string; by: string; commentCount: number; like: Like }) {
  const whose = `${by}’s entry for ${albumTitle}`;
  return (
    <div className="-ml-2.5 mt-1 flex items-center">
      <button
        type="button"
        aria-pressed={like.liked}
        aria-label={`Like ${whose}. ${like.count} ${like.count === 1 ? "like" : "likes"}`}
        disabled={like.isPending}
        onClick={like.toggle}
        className={cn(ICON_BUTTON, like.liked && "text-accent-gold hover:text-accent-gold")}
      >
        <Heart className="h-6 w-6" fill={like.liked ? "currentColor" : "none"} aria-hidden />
        {like.count > 0 && <span className="tabular-nums">{formatCount(like.count)}</span>}
      </button>
      <Link href={`/entry/${entryId}#comments`} aria-label={`Comment on ${whose}. ${commentCount} ${commentCount === 1 ? "comment" : "comments"}`} className={ICON_BUTTON}>
        <MessageCircle className="h-6 w-6" aria-hidden />
        {commentCount > 0 && <span className="tabular-nums">{formatCount(commentCount)}</span>}
      </Link>
      <ShareCardButton entryId={entryId} albumTitle={albumTitle} className={ICON_BUTTON}>
        <Send className="h-[22px] w-[22px]" aria-hidden />
        <span className="sr-only">Share {whose}</span>
      </ShareCardButton>
    </div>
  );
}

/** The album, who it's by and the rating. */
export function AlbumLine({
  album,
  rating,
  oneLine = false,
}: {
  album: { spotifyId: string; title: string; artist: { name: string } };
  rating: number | null;
  /** Keeps the height the same from one album to the next. */
  oneLine?: boolean;
}) {
  return (
    <div className="mt-1 flex items-start justify-between gap-x-5">
      <div className="min-w-0">
        <h2 className={cn("font-display text-2xl font-bold leading-[1.15] tracking-[-0.02em]", oneLine ? "truncate" : "line-clamp-2 break-words")}>
          <Link href={`/album/${album.spotifyId}`} className="underline-offset-4 hover:underline">
            {album.title}
          </Link>
        </h2>
        <p className="mt-1 truncate text-text-secondary">{album.artist.name}</p>
      </div>
      {rating !== null && (
        <div className="flex shrink-0 items-center gap-2 font-display text-2xl font-bold leading-[1.15] text-text-primary">
          <span aria-hidden>
            <HalfStarRating value={rating} size="sm" />
          </span>
          <span className="sr-only">Rated </span>
          {formatRating(rating)}
        </div>
      )}
    </div>
  );
}
