"use client";

import { useEffect, useRef, useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { Comments } from "@/components/entry/Comments";
import { favouriteScore } from "@/components/entry/TrackBars";
import { useLike } from "@/components/entry/useLike";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { AlbumLine, CommentPreview, PostActions, PostCover, PostHeader } from "./PostParts";
import { usePostComments } from "./usePostComments";

type Post = inferRouterOutputs<AppRouter>["feed"]["list"]["items"][number];
type Entry = Extract<Post, { kind: "entry" }>["entry"];

/**
 * One album in the feed. The same single column on every screen, and the same frame for every post:
 * who, the cover, the buttons, then the album with its rating and what they wrote.
 */
export function FeedEntry({ entry }: { entry: Entry }) {
  const { id, user, album, overallRating, reviewBody, publishedAt, commentCount, tracks, favouriteTrack } = entry;
  const like = useLike({ entryId: id, isLiked: entry.isLiked, likeCount: entry.likeCount });
  const comments = usePostComments();
  const { data: me } = trpc.auth.me.useQuery();
  const review = reviewBody?.trim();
  // Their own pick if they made one, or else whatever they rated highest.
  const topScore = tracks.length >= 3 ? favouriteScore(tracks) : null;
  const best = favouriteTrack ? [favouriteTrack.title] : tracks.filter((t) => t.rating === topScore).map((t) => t.title);
  const bestLabel = favouriteTrack ? "Favourite song: " : best.length === 1 ? "Top track: " : "Top tracks: ";

  return (
    <article className="pb-7 pt-4">
      <PostHeader user={user} publishedAt={publishedAt} />
      {/* Edge to edge on phones. */}
      <div className="-mx-4 mt-3 sm:mx-0">
        <PostCover entryId={id} label={`${user.displayName}’s entry for ${album.title}`} coverUrl={album.coverUrl} like={like} />
      </div>
      <PostActions
        entryId={id}
        albumSpotifyId={album.spotifyId}
        albumTitle={album.title}
        by={user.displayName}
        commentCount={commentCount}
        commentsOpen={comments.open}
        onToggleComments={comments.toggle}
        like={like}
      />
      <AlbumLine album={album} rating={overallRating} />

      {review && <Review text={review} by={user.displayName} />}
      {best.length > 0 && (
        <p className="mt-2.5 text-[15px] text-text-secondary">
          {bestLabel}
          <span className="text-text-primary">{best.join(", ")}</span>
        </p>
      )}
      {!comments.open && <CommentPreview comment={entry.topComment} count={commentCount} onOpen={comments.read} />}
      {comments.open && <Comments entryId={id} by={me?.username === user.username ? null : user.displayName} inFeed writing={comments.writing} />}
    </article>
  );
}

/** What they wrote, opened in place so reading it doesn't mean leaving the feed. */
function Review({ text, by }: { text: string; by: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [isCut, setIsCut] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || open) return;
    const observer = new ResizeObserver(() => setIsCut(el.scrollHeight > el.clientHeight + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  return (
    <div className="mt-3">
      <p ref={ref} className={cn("whitespace-pre-line break-words text-[17px] leading-relaxed text-text-primary", !open && "line-clamp-4")}>
        {text}
      </p>
      {isCut && !open && (
        <button type="button" onClick={() => setOpen(true)} className="-ml-2 px-2 py-2 text-[15px] font-semibold text-text-secondary hover:text-text-primary">
          Read more<span className="sr-only"> of {by}’s review</span>
        </button>
      )}
    </div>
  );
}
