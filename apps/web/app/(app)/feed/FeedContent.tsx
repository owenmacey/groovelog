"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { FeedEntry } from "@/components/feed/FeedEntry";
import { FeedGroup } from "@/components/feed/FeedGroup";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ConfirmEmailNote } from "./ConfirmEmailNote";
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
      <UpdateNote>
        <ConfirmEmailNote />
      </UpdateNote>
      <h1 className="sr-only">{scope === "everyone" ? "Everyone’s logs" : "From people you follow"}</h1>
      <div role="group" aria-label="Whose logs to show" className="-mx-4 flex border-b border-border-default sm:mx-0">
        <ScopeTab selected={scope === "following"} onClick={() => show("following")}>
          Following
        </ScopeTab>
        <ScopeTab selected={scope === "everyone"} onClick={() => show("everyone")}>
          Everyone
        </ScopeTab>
      </div>
      <Entries key={scope} scope={scope} />
    </>
  );
}

function ScopeTab({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "-mb-px h-12 flex-1 border-b-2 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold",
        selected ? "border-text-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary"
      )}
    >
      {children}
    </button>
  );
}

/** `after` is what was already shown above, when everyone's logs carry on from the people you follow. */
function Entries({ scope, after }: { scope: Scope; after?: Set<string> }) {
  const feed = trpc.feed.list.useInfiniteQuery({ scope }, { getNextPageParam: (page) => page.nextCursor });
  const { hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError } = feed;
  // Something logged between two pages pushes the last post onto the next one too.
  const posts = Array.from(new Map((feed.data?.pages ?? []).flatMap((p) => p.items).map((p) => [p.id, p])).values()).filter((p) => !after?.has(p.id));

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
  // Everything loaded so far was shown above. The marker keeps loading until something new turns up.
  if (after && posts.length === 0) return hasNextPage ? <div ref={endRef} className="h-px" /> : null;
  if (posts.length === 0) return scope === "following" ? <NothingFollowed /> : <NothingYet />;

  return (
    <>
      {after && <h2 className="border-t border-border-default pt-8 font-display text-2xl font-bold tracking-[-0.02em]">More from everyone</h2>}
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
        <>
          <p className="border-t border-border-default py-8 text-text-secondary">
            {scope === "following" ? "You’ve seen everything from the people you follow." : "That’s everything so far."}
          </p>
          {scope === "following" && <Entries scope="everyone" after={new Set(posts.map((p) => p.id))} />}
        </>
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
