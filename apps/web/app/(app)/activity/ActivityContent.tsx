"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { formatDistanceToNow } from "date-fns";
import { FollowButton } from "@/components/social/FollowButton";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";

type Item = inferRouterOutputs<AppRouter>["activity"]["list"]["items"][number];

export function ActivityContent() {
  const utils = trpc.useUtils();
  const query = trpc.activity.list.useInfiniteQuery({}, { getNextPageParam: (page) => page.nextCursor, staleTime: 0 });
  const items = Array.from(new Map((query.data?.pages ?? []).flatMap((p) => p.items).map((i) => [i.key, i])).values());

  // Once it's on screen it isn't new any more. The marks beside new rows stay until the next visit.
  const asOf = query.data?.pages[0]?.asOf;
  const { mutate: markSeen } = trpc.activity.seen.useMutation({ onSuccess: () => utils.activity.hasNew.setData(undefined, false) });
  useEffect(() => {
    if (asOf) markSeen({ asOf });
  }, [asOf, markSeen]);

  return (
    <>
      <h1 className="pt-2 font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:pt-4 sm:text-5xl">Activity</h1>
      {query.isPending ? (
        <div role="status" aria-label="Loading activity" className="skeleton mt-8 h-64 w-full rounded-sm" />
      ) : query.isError && items.length === 0 ? (
        <p className="mt-6 text-text-secondary">Your activity didn’t load. Try again in a minute.</p>
      ) : items.length === 0 ? (
        <p className="mt-6 text-text-secondary">Nothing yet. Likes, comments and new followers will show up here.</p>
      ) : (
        <>
          <ul className="mt-7 divide-y divide-border-default border-y border-border-default">
            {items.map((item) => (
              <Row key={item.key} item={item} />
            ))}
          </ul>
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
        </>
      )}
    </>
  );
}

function Row({ item }: { item: Item }) {
  const { kind, actor, entry, comment } = item;
  const entryName = entry && `${entry.isMine ? "your" : `${entry.by}’s`} entry for ${entry.title}`;
  const said = {
    comment: `commented on ${entryName}`,
    reply: `replied to you on ${entryName}`,
    entryLike: `liked ${entryName}`,
    commentLike: `liked your comment on ${entryName}`,
    follow: "followed you",
  }[kind];
  const href = comment ? `/entry/${entry?.id}#comment-${comment.id}` : entry ? `/entry/${entry.id}` : `/user/${actor.username}`;

  return (
    <li className="relative flex items-start gap-3 py-4">
      <Link href={`/user/${actor.username}`} tabIndex={-1} aria-hidden="true" className="relative z-10 shrink-0">
        <UserAvatar user={actor} size="md" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="break-words text-base leading-snug text-text-secondary">
          <Link href={`/user/${actor.username}`} className="relative z-10 font-semibold text-text-primary underline-offset-4 hover:underline">
            {actor.displayName}
          </Link>{" "}
          {/* Covers the whole row, so anywhere on it opens what it's about. */}
          <Link href={href} className="after:absolute after:inset-0 hover:text-text-primary">
            {said}
          </Link>
        </p>
        {comment && <p className="mt-1 line-clamp-2 break-words text-base leading-relaxed text-text-primary">{comment.body}</p>}
        <p className="mt-1 flex items-center gap-2 text-sm text-text-secondary">
          <time dateTime={item.at.toISOString()}>{formatDistanceToNow(item.at, { addSuffix: true }).replace(/^about /, "")}</time>
          {item.isNew && (
            <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary">
              <span aria-hidden className="h-2 w-2 rounded-full bg-[#F0443A]" />
              New
            </span>
          )}
        </p>
      </div>
      {kind === "follow" ? (
        <div className="relative z-10 shrink-0">
          <FollowButton userId={actor.id} username={actor.username} isFollowing={item.isFollowing} />
        </div>
      ) : (
        entry?.coverUrl && <img src={entry.coverUrl} alt="" className="h-14 w-14 shrink-0 object-cover" />
      )}
    </li>
  );
}
