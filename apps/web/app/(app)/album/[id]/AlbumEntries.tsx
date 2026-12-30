import Link from "next/link";
import { CommentLink } from "@/components/entry/CommentLink";
import { LikeButton } from "@/components/entry/LikeButton";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { UserAvatar } from "@/components/social/UserAvatar";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { useTimeZone } from "@/lib/use-time-zone";
import { formatDay, formatRating } from "@/lib/utils";

/** Members' published entries for this album. Reviews come first; the rest are just a rating. */
export function AlbumEntries({ spotifyId }: { spotifyId: string }) {
  const timeZone = useTimeZone();
  const query = trpc.entry.listAlbumEntries.useInfiniteQuery(
    { albumSpotifyId: spotifyId },
    { getNextPageParam: (page) => page.nextCursor }
  );
  const entries = query.data?.pages.flatMap((p) => p.items) ?? [];

  if (query.isLoading) {
    return (
      <div role="status" aria-label="Loading reviews" className="space-y-3">
        <div className="skeleton h-20 w-full rounded-sm" />
        <div className="skeleton h-20 w-full rounded-sm" />
      </div>
    );
  }
  if (query.isError && entries.length === 0) {
    return <p className="text-text-secondary">Couldn’t load these. Try again in a minute.</p>;
  }

  return (
    <>
      <ul className="divide-y divide-border-default border-y border-border-default">
        {entries.map(({ id, user, overallRating, reviewBody, listenedAt, publishedAt, likeCount, isLiked, commentCount }) => {
          const day = listenedAt ?? publishedAt;
          return (
            <li key={id} className="group relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 py-4 sm:gap-x-4">
              <UserAvatar user={user} size="md" />
              <div className="min-w-0">
                <div className="flex items-start justify-between gap-x-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5">
                      {/* Sits above the row's own link. */}
                      <Link
                        href={`/user/${user.username}`}
                        className="relative z-10 truncate text-[15px] font-semibold text-text-primary underline-offset-4 hover:underline"
                      >
                        {user.displayName}
                      </Link>
                      {user.isDayOne && <DayOneBadge />}
                    </p>
                    {day && <p className="text-sm text-text-secondary">{formatDay(day, timeZone)}</p>}
                  </div>
                  {overallRating !== null && (
                    <div className="flex shrink-0 items-center gap-2 pt-0.5 text-[15px] font-semibold text-text-primary">
                      <span aria-hidden="true">
                        <HalfStarRating value={overallRating} size="sm" />
                      </span>
                      <span className="sr-only">Rated </span>
                      {formatRating(overallRating)}
                    </div>
                  )}
                </div>
                {reviewBody && (
                  <p className="mt-2.5 line-clamp-5 max-w-[62ch] whitespace-pre-line break-words text-[15px] leading-relaxed text-text-primary">
                    {reviewBody}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2">
                  <LikeButton entryId={id} isLiked={isLiked} likeCount={likeCount} by={user.displayName} className="relative z-10" />
                  <CommentLink entryId={id} count={commentCount} by={user.displayName} className="relative z-10" />
                  <Link
                    href={`/entry/${id}`}
                    className="ml-2 text-sm text-text-secondary underline-offset-4 after:absolute after:inset-0 group-hover:underline"
                  >
                    {reviewBody ? "Read the whole entry" : "See the entry"}
                    <span className="sr-only">, by {user.displayName}</span>
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {query.hasNextPage && (
        <Button
          variant="secondary"
          className="mt-4 h-10 rounded-sm font-semibold"
          loading={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Show more
        </Button>
      )}
    </>
  );
}
