"use client";

import { useState } from "react";
import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { REPORT_REASONS, type ReportReason } from "@groovelog/validators";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";

type Overview = inferRouterOutputs<AppRouter>["moderation"]["overview"];

const ago = (date: Date) => formatDistanceToNow(date, { addSuffix: true }).replace(/^about /, "");
const nameLink = "font-semibold text-text-primary underline-offset-4 hover:underline";

export function ReportsContent() {
  const { data, isError } = trpc.moderation.overview.useQuery();

  return (
    <>
      <h1 className="font-display text-3xl font-bold tracking-[-0.03em] sm:text-4xl">Reports</h1>
      <p className="mt-2 text-text-secondary">Only you can open this page.</p>

      {isError ? (
        <p className="mt-8 text-text-secondary">The reports didn’t load. Try again in a minute.</p>
      ) : !data ? (
        <div role="status" aria-label="Loading reports" className="skeleton mt-8 h-40 w-full rounded-sm" />
      ) : (
        <>
          <section className="mt-9">
            <h2 className="font-display text-xl font-bold tracking-[-0.01em]">Accounts</h2>
            {data.accounts.length === 0 ? (
              <p className="mt-3 text-text-secondary">Nothing to check.</p>
            ) : (
              <>
                <p className="mt-1 text-text-secondary">These accounts work as normal until you decide.</p>
                <ul className="mt-4 divide-y divide-border-default border-y border-border-default">
                  {data.accounts.map((a) => (
                    <ReportedAccount key={a.user.id} account={a} />
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="mt-12">
            <h2 className="font-display text-xl font-bold tracking-[-0.01em]">Comments</h2>
            {data.reported.length === 0 ? (
              <p className="mt-3 text-text-secondary">Nothing to check.</p>
            ) : (
              <>
                <p className="mt-1 text-text-secondary">Until you decide, only the person who wrote each one can still see it.</p>
                <ul className="mt-4 divide-y divide-border-default border-y border-border-default">
                  {data.reported.map((c) => (
                    <ReportedComment key={c.id} comment={c} />
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="mt-12">
            <h2 className="font-display text-xl font-bold tracking-[-0.01em]">Banned</h2>
            {data.banned.length === 0 ? (
              <p className="mt-3 text-text-secondary">Nobody is banned.</p>
            ) : (
              <ul className="mt-4 divide-y divide-border-default border-y border-border-default">
                {data.banned.map((u) => (
                  <BannedPerson key={u.id} user={u} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

function useRefresh() {
  const utils = trpc.useUtils();
  return () => utils.moderation.invalidate();
}

function ReportedAccount({ account: { user, reports } }: { account: Overview["accounts"][number] }) {
  const [confirmBan, setConfirmBan] = useState(false);
  const refresh = useRefresh();
  const resolve = trpc.moderation.resolveAccount.useMutation({
    onSuccess: async (_, { action }) => {
      toast.success(action === "ban" ? `${user.displayName} is banned.` : "Cleared.");
      await refresh();
    },
    onError: async (err) => {
      toast.error(err.data?.code === "INTERNAL_SERVER_ERROR" || !err.data ? "That didn’t save. Try again in a minute." : err.message);
      await refresh();
    },
  });
  const act = (action: "dismiss" | "ban") =>
    resolve.mutate({ userId: user.id, action, seenUpTo: reports.reduce((latest, r) => (r.createdAt > latest ? r.createdAt : latest), new Date(0)) });

  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 py-5">
      <UserAvatar user={user} size="md" />
      <div className="min-w-0">
        <p className="text-sm text-text-secondary">
          <Link href={`/user/${user.username}`} className={`${nameLink} text-[15px]`}>
            {user.displayName}
          </Link>{" "}
          (@{user.username})
        </p>
        {user.bio && <p className="mt-1 whitespace-pre-line break-words text-sm text-text-secondary">Bio: {user.bio}</p>}
        <ul className="mt-3 space-y-3">
          {reports.map((r) => (
            <li key={r.reporter.id}>
              <p className="text-base font-semibold text-text-primary">{REPORT_REASONS[r.reason as ReportReason] ?? r.reason}</p>
              {r.note && <p className="mt-0.5 whitespace-pre-line break-words text-base leading-relaxed text-text-primary">{r.note}</p>}
              <p className="mt-0.5 text-sm text-text-secondary">
                Reported by{" "}
                <Link href={`/user/${r.reporter.username}`} className={nameLink}>
                  {r.reporter.displayName}
                </Link>{" "}
                {ago(r.createdAt)}
              </p>
            </li>
          ))}
        </ul>
        {user.bannedAt && <p className="mt-2 text-sm text-text-secondary">{user.displayName} is already banned.</p>}

        {confirmBan ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <p className="w-full text-sm text-text-secondary">
              Ban {user.displayName}? They can still read the site, but not post, rate, comment, like, follow or change their profile. Their profile and what they’ve
              already posted stay up. You can undo the ban below.
            </p>
            <Button variant="danger" className="h-10 rounded-sm" loading={resolve.isPending} onClick={() => act("ban")}>
              Ban account
            </Button>
            <Button variant="ghost" className="h-10 rounded-sm" onClick={() => setConfirmBan(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" className="h-10 rounded-sm font-semibold" loading={resolve.isPending} onClick={() => act("dismiss")}>
              {user.bannedAt ? "Clear" : "Nothing wrong"}
            </Button>
            {!user.isAdmin && !user.bannedAt && (
              <Button variant="ghost" className="h-10 rounded-sm" disabled={resolve.isPending} onClick={() => setConfirmBan(true)}>
                Ban
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function ReportedComment({ comment }: { comment: Overview["reported"][number] }) {
  const { user, entry, reports } = comment;
  const [confirmBan, setConfirmBan] = useState(false);
  const refresh = useRefresh();
  const resolve = trpc.moderation.resolve.useMutation({
    onSuccess: async (_, { action }) => {
      toast.success(
        action === "keep" ? "Kept. It’s back on the page." : action === "delete" ? "Deleted." : `Deleted, and ${user.displayName} is banned.`
      );
      await refresh();
    },
    onError: async (err) => {
      toast.error(err.data?.code === "INTERNAL_SERVER_ERROR" || !err.data ? "That didn’t save. Try again in a minute." : err.message);
      await refresh();
    },
  });
  const act = (action: "keep" | "delete" | "ban") => resolve.mutate({ commentId: comment.id, action });
  const busy = (action: string) => resolve.isPending && resolve.variables?.action === action;

  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 py-5">
      <UserAvatar user={user} size="md" />
      <div className="min-w-0">
        <p className="text-sm text-text-secondary">
          <Link href={`/user/${user.username}`} className={`${nameLink} text-[15px]`}>
            {user.displayName}
          </Link>{" "}
          (@{user.username}) {ago(comment.createdAt)}, on{" "}
          <Link href={`/entry/${entry.id}#comments`} className={nameLink}>
            {entry.user.displayName}’s entry for {entry.album.title}
          </Link>
        </p>
        <p className="mt-2 whitespace-pre-line break-words text-base leading-relaxed text-text-primary">{comment.body}</p>
        <p className="mt-2 text-sm text-text-secondary">
          Reported by{" "}
          {reports.map(({ reporter, createdAt }, i) => (
            <span key={reporter.id}>
              {i > 0 && ", "}
              <Link href={`/user/${reporter.username}`} className={nameLink}>
                {reporter.displayName}
              </Link>{" "}
              {ago(createdAt)}
            </span>
          ))}
          {comment.deletedAt && ". It has since been deleted, so nobody else can see it."}
          {user.bannedAt && ` ${user.displayName} is already banned.`}
        </p>

        {confirmBan ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <p className="w-full text-sm text-text-secondary">
              Delete this comment and ban {user.displayName}? They can still read the site, but not post, rate, comment, like, follow or change their profile. What they’ve
              already posted stays up. You can undo the ban below.
            </p>
            <Button variant="danger" className="h-10 rounded-sm" loading={busy("ban")} onClick={() => act("ban")}>
              Delete and ban
            </Button>
            <Button variant="ghost" className="h-10 rounded-sm" onClick={() => setConfirmBan(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            {!comment.deletedAt && (
              <Button variant="secondary" className="h-10 rounded-sm font-semibold" loading={busy("keep")} disabled={resolve.isPending} onClick={() => act("keep")}>
                Keep
              </Button>
            )}
            <Button variant="secondary" className="h-10 rounded-sm font-semibold" loading={busy("delete")} disabled={resolve.isPending} onClick={() => act("delete")}>
              {comment.deletedAt ? "Clear" : "Delete"}
            </Button>
            {!user.isAdmin && !user.bannedAt && (
              <Button variant="ghost" className="h-10 rounded-sm" disabled={resolve.isPending} onClick={() => setConfirmBan(true)}>
                Delete and ban
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function BannedPerson({ user }: { user: Overview["banned"][number] }) {
  const refresh = useRefresh();
  const unban = trpc.moderation.unban.useMutation({
    onSuccess: async () => {
      toast.success(`${user.displayName} can post again.`);
      await refresh();
    },
    onError: () => toast.error("That didn’t save. Try again in a minute."),
  });
  return (
    <li className="flex items-center gap-3 py-3">
      <UserAvatar user={user} size="md" />
      <p className="min-w-0 flex-1 text-sm text-text-secondary">
        <Link href={`/user/${user.username}`} className={`${nameLink} text-[15px]`}>
          {user.displayName}
        </Link>
        <span className="block">
          @{user.username}, banned {user.bannedAt && ago(user.bannedAt)}
        </span>
      </p>
      <Button variant="secondary" className="h-10 rounded-sm font-semibold" loading={unban.isPending} onClick={() => unban.mutate({ userId: user.id })}>
        Undo ban
      </Button>
    </li>
  );
}
