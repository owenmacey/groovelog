"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { FeedEntry } from "@/components/feed/FeedEntry";
import { FeedGroup } from "@/components/feed/FeedGroup";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { FilterButton } from "../search/FilterRow";
import { FeedSkeleton } from "./FeedSkeleton";
import { UpdateNote } from "./UpdateNote";

type Scope = "following" | "everyone";

export function FeedContent() {
  const pathname = usePathname();
  // In the URL, so going back from an entry finds the same list.
  const scope: Scope = useSearchParams().get("show") === "everyone" ? "everyone" : "following";
  const show = (next: Scope) => window.history.replaceState(null, "", next === "everyone" ? `${pathname}?show=everyone` : pathname);

  return (
    <>
      <UpdateNote />
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-5 pt-2 sm:pt-4">
        <h1 className="font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-4xl md:text-5xl">
          {scope === "everyone" ? "Everyone’s logs" : "From people you follow"}
        </h1>
        <div role="group" aria-label="Whose logs to show" className="flex gap-1.5">
          <FilterButton selected={scope === "following"} onClick={() => show("following")}>
            Following
          </FilterButton>
          <FilterButton selected={scope === "everyone"} onClick={() => show("everyone")}>
            Everyone
          </FilterButton>
        </div>
      </div>
      <Entries key={scope} scope={scope} />
    </>
  );
}

function Entries({ scope }: { scope: Scope }) {
  const feed = trpc.feed.list.useInfiniteQuery({ scope }, { getNextPageParam: (page) => page.nextCursor });
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError } = feed;
  // Something logged between two pages pushes the last post onto the next one too.
  const posts = Array.from(new Map((feed.data?.pages ?? []).flatMap((p) => p.items).map((p) => [p.id, p])).values());

  // Loads the next page just before the end is reached. After a failure it waits for the button.
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const end = endRef.current;
    if (!end || !hasNextPage || isFetchingNextPage || isFetchNextPageError) return;
    const observer = new IntersectionObserver(([e]) => e?.isIntersecting && void fetchNextPage(), { rootMargin: "800px" });
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  if (feed.isLoading) return <FeedSkeleton />;
  if (feed.isError && posts.length === 0) {
    return (
      <div className="py-12">
        <p className="text-text-secondary">The feed didn’t load. Try again in a minute.</p>
        <Button variant="secondary" className="mt-5 h-10 rounded-sm font-semibold" onClick={() => void feed.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (posts.length === 0) return scope === "following" ? <NothingFollowed /> : <NothingYet />;

  return (
    <>
      <ol className="divide-y divide-border-default">
        {posts.map((post) => (
          <li key={post.id}>{post.kind === "group" ? <FeedGroup group={post} /> : <FeedEntry entry={post.entry} />}</li>
        ))}
      </ol>
      <div ref={endRef} />
      {hasNextPage ? (
        <Button
          variant="secondary"
          className="mt-4 h-10 rounded-sm font-semibold"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          Show more
        </Button>
      ) : (
        <p className="border-t border-border-default py-8 text-text-secondary">
          That’s everything so far.
          {scope === "following" && (
            <>
              {" "}
              <Link href="/following" className="font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary">
                See who you follow
              </Link>
            </>
          )}
        </p>
      )}
    </>
  );
}

/** Nobody followed, or nobody followed has logged anything: say what to do, then show what there is. */
function NothingFollowed() {
  const { data: me } = trpc.auth.me.useQuery();
  const following = trpc.user.getFollowing.useInfiniteQuery(
    { userId: me?.id ?? "", limit: 20 },
    { enabled: !!me, getNextPageParam: (page) => page.nextCursor }
  );
  const followsSomeone = (following.data?.pages[0]?.items.length ?? 0) > 0;

  return (
    <>
      <div className="py-8">
        <p className="max-w-[52ch] text-lg text-text-primary">
          {followsSomeone
            ? "The people you follow haven’t logged anything yet. Their albums will show up here when they do."
            : "You’re not following anyone yet. Follow people and the albums they log will show up here."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ActionLink href="/invite" main>
            Invite a friend
          </ActionLink>
          <ActionLink href="/search?type=people">Find people</ActionLink>
        </div>
      </div>
      <h2 className="mt-8 font-display text-2xl font-bold tracking-[-0.02em]">Until then, here’s everyone</h2>
      <Entries scope="everyone" />
    </>
  );
}

function NothingYet() {
  return (
    <div className="py-8">
      <p className="text-lg text-text-primary">No one has logged an album yet. Be the first.</p>
      <div className="mt-6">
        <ActionLink href="/search" main>
          Pick an album
        </ActionLink>
      </div>
    </div>
  );
}

function ActionLink({ href, main = false, children }: { href: string; main?: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`inline-flex h-11 items-center rounded-sm px-5 text-[15px] font-semibold transition-colors ${
        main
          ? "bg-accent-gold text-text-inverse hover:bg-accent-amber"
          : "border border-border-default bg-bg-elevated text-text-primary hover:border-border-strong"
      }`}
    >
      {children}
    </Link>
  );
}
