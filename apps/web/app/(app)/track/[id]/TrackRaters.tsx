import Link from "next/link";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { formatRating } from "@/lib/utils";

/** Members who rated this song. Each row opens the album entry the rating came from. */
export function TrackRaters({ spotifyId }: { spotifyId: string }) {
  const query = trpc.entry.listTrackRatings.useInfiniteQuery(
    { trackSpotifyId: spotifyId },
    { getNextPageParam: (page) => page.nextCursor }
  );
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];

  if (query.isLoading) return <div role="status" aria-label="Loading ratings" className="skeleton h-32 w-full rounded-sm" />;
  if (query.isError && rows.length === 0) return <p className="text-text-secondary">Couldn’t load these. Try again in a minute.</p>;

  return (
    <>
      <ul className="divide-y divide-border-default border-y border-border-default">
        {rows.map(({ entryId, rating, user }) => (
          <li key={entryId}>
            <Link href={`/entry/${entryId}`} className="group flex min-h-14 items-center gap-3 py-2">
              <UserAvatar user={user} size="sm" />
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="truncate text-[15px] font-semibold text-text-primary underline-offset-4 group-hover:underline">
                  {user.displayName}
                </span>
                {user.isDayOne && <DayOneBadge />}
              </span>
              <span className="flex shrink-0 items-center gap-2 text-[15px] font-semibold text-text-primary">
                <span aria-hidden="true">
                  <HalfStarRating value={rating} readOnly size="sm" />
                </span>
                <span className="sr-only">Rated </span>
                {formatRating(rating)}
              </span>
            </Link>
          </li>
        ))}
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
