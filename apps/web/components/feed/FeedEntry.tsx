import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { CommentLink } from "@/components/entry/CommentLink";
import { LikeButton } from "@/components/entry/LikeButton";
import { favouriteScore } from "@/components/entry/TrackBars";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { UserAvatar } from "@/components/social/UserAvatar";
import { cn, formatRating } from "@/lib/utils";

type Post = inferRouterOutputs<AppRouter>["feed"]["list"]["items"][number];
type Entry = Extract<Post, { kind: "entry" }>["entry"];

/**
 * One post in the feed. Every post has the same frame, so scrolling feels even: who, the cover, then
 * the album and its rating. What someone wrote goes underneath, which is all that sets a review apart.
 * On wide screens the cover moves to the side, so the person, their rating and their words lead.
 */
export function FeedEntry({ entry }: { entry: Entry }) {
  const { id, user, album, overallRating, reviewBody, publishedAt, likeCount, isLiked, commentCount, tracks, favouriteTrack } = entry;
  const review = reviewBody?.trim();
  // Their own pick if they made one, or else whatever they rated highest.
  const topScore = tracks.length >= 3 ? favouriteScore(tracks) : null;
  const best = favouriteTrack ? [favouriteTrack.title] : tracks.filter((t) => t.rating === topScore).map((t) => t.title);
  const bestLabel = favouriteTrack ? "Favourite song: " : best.length === 1 ? "Top track: " : "Top tracks: ";

  return (
    <article className="py-8 md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-10 md:py-12">
      <PostHeader user={user} publishedAt={publishedAt} className="md:col-start-2" />

      {/* Edge to edge on phones. */}
      <Link
        href={`/entry/${id}`}
        aria-label={`${user.displayName}’s entry for ${album.title}`}
        className="-mx-4 mt-3.5 block aspect-square bg-bg-elevated sm:mx-0 md:col-start-1 md:row-span-2 md:row-start-1 md:mt-0 md:self-start"
      >
        {album.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={album.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </Link>

      <div className="min-w-0 md:col-start-2">
        <div className="mt-4 flex items-start justify-between gap-x-5 md:block">
          <div className="min-w-0">
            <h2 className="line-clamp-2 break-words font-display text-2xl font-bold leading-[1.1] tracking-[-0.02em]">
              <Link href={`/album/${album.spotifyId}`} className="underline-offset-4 hover:underline">
                {album.title}
              </Link>
            </h2>
            <p className="mt-1 truncate text-text-secondary">{album.artist.name}</p>
          </div>
          {overallRating !== null && (
            <div className="flex shrink-0 items-center gap-2 pt-1 font-semibold text-text-primary md:mt-4 md:gap-3.5 md:pt-0 md:font-display md:text-4xl md:font-bold md:leading-none md:tracking-[-0.02em]">
              <span aria-hidden className="md:order-last">
                <HalfStarRating value={overallRating} size="sm" className="md:hidden" />
                <HalfStarRating value={overallRating} size="lg" className="hidden md:inline-flex" />
              </span>
              <span className="sr-only">Rated </span>
              {formatRating(overallRating)}
            </div>
          )}
        </div>

        {review && <p className="mt-4 line-clamp-6 whitespace-pre-line break-words text-base leading-relaxed text-text-primary md:mt-5 md:text-xl md:leading-relaxed">{review}</p>}
        {best.length > 0 && (
          <p className="mt-3 text-sm text-text-secondary md:mt-4 md:text-base">
            {bestLabel}
            <span className="text-text-primary">{best.join(", ")}</span>
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-2 md:mt-6">
          <LikeButton entryId={id} isLiked={isLiked} likeCount={likeCount} by={user.displayName} />
          <CommentLink entryId={id} count={commentCount} by={user.displayName} />
          <Link href={`/entry/${id}`} className="ml-2 text-sm text-text-secondary underline-offset-4 hover:text-text-primary hover:underline">
            {review ? "Read the whole entry" : "See the entry"}
            <span className="sr-only">
              , {album.title} by {user.displayName}
            </span>
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Who posted and when: the same top line on every post. */
export function PostHeader({
  user,
  publishedAt,
  children,
  className,
}: {
  user: Entry["user"];
  publishedAt: Date | null;
  /** Follows the name, as in "Sam logged 6 albums". Wide screens only: on phones it would squeeze the name. */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5 text-[15px] text-text-secondary md:text-xl", className)}>
      <UserAvatar user={user} size="sm" />
      <Link href={`/user/${user.username}`} className="truncate font-semibold text-text-primary underline-offset-4 hover:underline">
        {user.displayName}
      </Link>
      {user.isDayOne && <DayOneBadge />}
      {children && <span className="hidden shrink-0 md:inline">{children}</span>}
      {publishedAt && (
        <time dateTime={publishedAt.toISOString()} className="ml-auto shrink-0 text-sm">
          {formatDistanceToNow(publishedAt, { addSuffix: true }).replace(/^about /, "")}
        </time>
      )}
    </div>
  );
}
