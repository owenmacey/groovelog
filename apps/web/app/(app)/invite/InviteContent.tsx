"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { InviteLinkBox } from "@/components/share/InviteLinkBox";
import { UserAvatar } from "@/components/social/UserAvatar";
import { FollowButton } from "@/components/social/FollowButton";

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function InviteContent() {
  const { data: me, isLoading } = trpc.auth.me.useQuery();
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), 300);
  const search = trpc.user.search.useQuery({ query: q }, { enabled: q.length >= 2 });
  const results = q.length >= 2 ? (search.data?.users ?? []) : [];

  return (
    <div className="pb-16 pt-4">
      <h1 className="font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary sm:text-5xl">
        Invite friends
      </h1>
      <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-text-secondary sm:text-lg">
        Send this link to people whose taste you want to see. When they join through it, you follow each other.
      </p>

      <section className="mt-8" aria-label="Your invite link">
        <p className="mb-2 text-sm font-medium text-text-secondary">Your link</p>
        {isLoading || !me ? (
          <div className="h-12 animate-pulse rounded-sm bg-bg-surface" />
        ) : (
          <InviteLinkBox username={me.username} />
        )}
        {me && (
          <p className="mt-3 text-sm text-text-secondary">
            It opens a page with your latest ratings.{" "}
            <Link href={`/join/${me.username}`} className="font-medium text-text-primary underline underline-offset-4 decoration-border-strong hover:decoration-text-primary">
              See what they’ll see
            </Link>
          </p>
        )}
      </section>

      <section className="mt-14 border-t border-border-default pt-10" aria-label="Find people you know">
        <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-text-primary">Find people you know</h2>
        <p className="mt-2 text-sm text-text-secondary">Already on Groovelog? Search by name or username.</p>
        <label className="relative mt-5 block">
          <span className="sr-only">Search people</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-tertiary" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or username"
            autoComplete="off"
            autoCapitalize="none"
            className="h-12 w-full rounded-sm border border-border-default bg-bg-elevated pl-12 pr-4 text-base text-text-primary placeholder:text-text-secondary transition-colors hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
          />
        </label>

        {q.length >= 2 && (
          <ul className="mt-4 border-t border-border-default" aria-live="polite">
            {search.isLoading && <li className="py-4 text-sm text-text-secondary">Searching…</li>}
            {search.isSuccess && results.length === 0 && (
              <li className="py-4 text-sm text-text-secondary">
                No one called “{q}” yet. Send them your link.
              </li>
            )}
            {results.map((u) => (
              <li key={u.id} className="flex items-center gap-3 border-b border-border-default py-3">
                <Link href={`/user/${u.username}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold">
                  <UserAvatar user={u} size="md" />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold text-text-primary">{u.displayName}</span>
                    <span className="block truncate font-mono text-xs text-text-secondary">@{u.username}</span>
                  </span>
                </Link>
                <FollowButton userId={u.id} username={u.username} isFollowing={u.isFollowing} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
