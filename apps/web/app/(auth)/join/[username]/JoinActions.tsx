"use client";

import Link from "next/link";
import { trpc } from "@/lib/trpc";

/** Join buttons, or, for someone already logged in, a way to their inviter's profile instead. */
export function JoinActions({ username, displayName }: { username: string; displayName: string }) {
  const { data: me, isLoading } = trpc.auth.me.useQuery();
  const primary =
    "inline-flex h-12 w-full items-center justify-center rounded-sm bg-accent-gold px-6 text-base font-semibold text-text-inverse transition-colors hover:bg-accent-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";

  if (!isLoading && me) {
    return (
      <div className="mt-10">
        <p className="text-sm text-text-secondary">
          {me.username === username ? "This is your invite link. Send it to someone." : "You’re already on Groovelog."}
        </p>
        <Link href={me.username === username ? "/invite" : `/user/${username}`} className={`${primary} mt-4`}>
          {me.username === username ? "Go to Invite friends" : `See ${displayName}’s profile`}
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-10">
      <Link href={`/register?invite=${encodeURIComponent(username)}`} className={primary}>
        Start your log
      </Link>
      <p className="mt-6 text-sm text-text-secondary">
        Already keeping one?{" "}
        <Link
          href={`/login?from=${encodeURIComponent(`/user/${username}`)}`}
          className="font-semibold text-accent-gold underline-offset-4 hover:text-accent-amber hover:underline"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}
