"use client";

import Link from "next/link";
import { PersonRow } from "@/components/search/PersonRow";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";

const linkClass = "font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary";

export function FollowingContent() {
  const { data: me } = trpc.auth.me.useQuery();
  const query = trpc.user.getFollowing.useInfiniteQuery(
    { userId: me?.id ?? "", limit: 20 },
    { enabled: !!me, getNextPageParam: (page) => page.nextCursor }
  );
  const people = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="max-w-3xl pt-2 sm:pt-4">
      <h1 className="mb-6 font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">People you follow</h1>
      {query.isPending ? (
        <div role="status" aria-label="Loading people" className="skeleton h-64 w-full rounded-sm" />
      ) : query.isError && people.length === 0 ? (
        <p className="text-text-secondary">This list didn’t load. Try again in a minute.</p>
      ) : (
        <>
          {people.length === 0 ? (
            <p className="text-lg text-text-primary">You’re not following anyone yet.</p>
          ) : (
            <ul className="divide-y divide-border-default border-y border-border-default">
              {people.map((p) => (
                <PersonRow key={p.id} person={p} />
              ))}
            </ul>
          )}
          {query.hasNextPage && (
            <Button
              variant="secondary"
              className="mt-6 h-10 rounded-sm font-semibold"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Show more
            </Button>
          )}
          <p className="mt-8 text-text-secondary">
            <Link href="/search?type=people" className={linkClass}>
              Find people
            </Link>{" "}
            or{" "}
            <Link href="/invite" className={linkClass}>
              invite a friend
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
