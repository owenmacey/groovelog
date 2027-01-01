"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { Comments } from "@/components/entry/Comments";
import { useLike } from "@/components/entry/useLike";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { AlbumLine, CommentPreview, PostActions, PostCover, PostHeader } from "./PostParts";
import { usePostComments } from "./usePostComments";

type Group = Extract<inferRouterOutputs<AppRouter>["feed"]["list"]["items"][number], { kind: "group" }>;

const ARROW =
  "absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm bg-bg-base text-text-primary transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold md:inline-flex";

/**
 * Several albums rated in one sitting, best first. One full-size post to swipe through, so each album
 * gets the same cover, likes and comments as one posted alone. The small covers show there's more.
 */
export function FeedGroup({ group }: { group: Group }) {
  const { user, count, entries, publishedAt } = group;
  const more = count - entries.length;
  const slidesRef = useRef<HTMLUListElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const comments = usePostComments();
  const { data: me } = trpc.auth.me.useQuery();
  const current = entries[at] ?? entries[0]!;
  const like = useLike({ entryId: current.id, isLiked: current.isLiked, likeCount: current.likeCount });

  const show = (index: number) => {
    const el = slidesRef.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollTo({ left: index * el.clientWidth, behavior: still ? "auto" : "smooth" });
  };

  // Keeps the current small cover in sight. Moves that row only, never the page.
  useEffect(() => {
    const row = thumbsRef.current;
    const thumb = row?.children[at] as HTMLElement | undefined;
    if (row && thumb) row.scrollLeft = thumb.offsetLeft - (row.clientWidth - thumb.clientWidth) / 2;
  }, [at]);

  return (
    <article className="pb-7 pt-4">
      <PostHeader user={user} publishedAt={publishedAt}>
        Logged {count} albums
      </PostHeader>

      <div className="relative -mx-4 mt-3 sm:mx-0">
        <ul
          ref={slidesRef}
          aria-label={`Albums ${user.displayName} logged`}
          onScroll={(e) => {
            const { scrollLeft, clientWidth } = e.currentTarget;
            const next = Math.min(entries.length - 1, Math.max(0, Math.round(scrollLeft / clientWidth)));
            if (next === at) return;
            setAt(next);
            // The open comments belong to the album that was showing.
            comments.shut();
          }}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {entries.map(({ id, album }) => (
            <li key={id} className="w-full shrink-0 snap-center snap-always">
              <PostCover entryId={id} label={`${user.displayName}’s entry for ${album.title}`} coverUrl={album.coverUrl} like={like} />
            </li>
          ))}
        </ul>
        <span aria-hidden className="pointer-events-none absolute right-3 top-3 rounded-sm bg-bg-base px-2 py-1 text-sm font-semibold tabular-nums text-text-primary">
          {at + 1}/{entries.length}
        </span>
        {at > 0 && (
          <button type="button" aria-label="Previous album" onClick={() => show(at - 1)} className={`${ARROW} left-3`}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        )}
        {at < entries.length - 1 && (
          <button type="button" aria-label="Next album" onClick={() => show(at + 1)} className={`${ARROW} right-3`}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>

      <div
        ref={thumbsRef}
        role="group"
        aria-label="Choose an album"
        className="relative -mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {entries.map(({ id, album }, i) => (
          <button
            key={id}
            type="button"
            aria-label={album.title}
            aria-current={i === at}
            onClick={() => show(i)}
            className={cn(
              "h-14 w-14 shrink-0 border-2 bg-bg-elevated transition-opacity focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold",
              i === at ? "border-text-primary" : "border-transparent opacity-60 hover:opacity-100"
            )}
          >
            {album.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={album.coverUrl} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
            )}
          </button>
        ))}
      </div>

      <PostActions
        entryId={current.id}
        albumSpotifyId={current.album.spotifyId}
        albumTitle={current.album.title}
        by={user.displayName}
        commentCount={current.commentCount}
        commentsOpen={comments.open}
        onToggleComments={comments.toggle}
        like={like}
      />
      <div aria-live="polite">
        <AlbumLine album={current.album} rating={current.overallRating} oneLine />
      </div>
      {!comments.open && <CommentPreview comment={current.topComment} count={current.commentCount} onOpen={comments.read} />}
      {comments.open && <Comments entryId={current.id} by={me?.username === user.username ? null : user.displayName} inFeed writing={comments.writing} />}
      {more > 0 && (
        <Link href={`/user/${user.username}`} className="mt-1 inline-block py-1.5 text-[15px] text-text-secondary underline-offset-4 hover:text-text-primary hover:underline">
          And {more} more in {user.displayName}’s log
        </Link>
      )}
    </article>
  );
}
