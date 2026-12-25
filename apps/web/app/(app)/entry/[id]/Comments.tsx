"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { COMMENT_MAX } from "@groovelog/validators";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { cn, formatCount } from "@/lib/utils";

/** Marks everything that shows a comment count as out of date. */
function useRefreshComments(entryId: string) {
  const utils = trpc.useUtils();
  return async () => {
    void utils.feed.list.invalidate(undefined, { refetchType: "none" });
    void utils.entry.listAlbumEntries.invalidate(undefined, { refetchType: "none" });
    await utils.comment.list.invalidate({ entryId });
  };
}

/** The conversation under an entry. `by` is whose entry it is, or null when it's your own. */
export function Comments({ entryId, by }: { entryId: string; by: string | null }) {
  const { data: me, isLoading: meLoading } = trpc.auth.me.useQuery();
  const query = trpc.comment.list.useInfiniteQuery({ entryId }, { getNextPageParam: (page) => page.nextCursor });
  // The first page holds the newest, so later pages go on top.
  const comments = Array.from(
    new Map((query.data ? [...query.data.pages].reverse() : []).flatMap((p) => p.items).map((c) => [c.id, c])).values()
  );
  const count = query.data?.pages[0]?.count ?? 0;

  // The page is filled in after it opens, so a link to #comments has to scroll itself.
  const sectionRef = useRef<HTMLElement>(null);
  const loaded = !query.isLoading;
  useEffect(() => {
    if (loaded && window.location.hash === "#comments") sectionRef.current?.scrollIntoView();
  }, [loaded]);

  return (
    <section ref={sectionRef} id="comments" className="mt-12 max-w-[42rem] scroll-mt-20">
      <h2 className="font-display text-xl font-bold tracking-[-0.01em]">
        Comments{" "}{count > 0 && <span className="ml-1 font-normal text-text-secondary">{count}</span>}
      </h2>

      {query.isLoading ? (
        <div role="status" aria-label="Loading comments" className="skeleton mt-4 h-20 w-full rounded-sm" />
      ) : query.isError && comments.length === 0 ? (
        <p className="mt-3 text-text-secondary">The comments didn’t load. Try again in a minute.</p>
      ) : (
        <>
          {query.hasNextPage && (
            <Button
              variant="secondary"
              className="mt-4 h-10 rounded-sm font-semibold"
              loading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              Show earlier comments
            </Button>
          )}
          {comments.length > 0 && (
            <ul className="mt-2 divide-y divide-border-default">
              {comments.map((c) => (
                <Comment key={c.id} comment={c} entryId={entryId} />
              ))}
            </ul>
          )}
          {me ? (
            <CommentForm entryId={entryId} me={me} first={count === 0} by={by} />
          ) : (
            !meLoading && <LoggedOut count={count} />
          )}
        </>
      )}
    </section>
  );
}

function LoggedOut({ count }: { count: number }) {
  const pathname = usePathname();
  return (
    <p className="mt-4 text-text-secondary">
      {count === 0 && "No comments yet. "}
      <Link
        href={`/login?from=${encodeURIComponent(pathname)}`}
        className="font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary"
      >
        Log in to comment
      </Link>
    </p>
  );
}

type CommentData = {
  id: string;
  body: string;
  createdAt: Date;
  editedAt: Date | null;
  likeCount: number;
  isLiked: boolean;
  isMine: boolean;
  canDelete: boolean;
  user: { username: string; displayName: string; avatarUrl: string | null; isDayOne: boolean };
};

const action =
  "inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-sm text-text-secondary underline-offset-4 transition-colors hover:text-text-primary";

function Comment({ comment, entryId }: { comment: CommentData; entryId: string }) {
  const { user } = comment;
  const [mode, setMode] = useState<"read" | "edit" | "delete">("read");
  const refresh = useRefreshComments(entryId);
  const remove = trpc.comment.delete.useMutation({
    onSuccess: refresh,
    onError: () => toast.error("That comment didn’t delete. Try again in a minute."),
  });
  const edit = trpc.comment.edit.useMutation({
    onSuccess: async () => {
      await refresh();
      setMode("read");
    },
  });

  return (
    <li className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 py-4">
      <Link href={`/user/${user.username}`} tabIndex={-1} aria-hidden="true">
        <UserAvatar user={user} size="md" />
      </Link>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-sm text-text-secondary">
          <Link href={`/user/${user.username}`} className="truncate text-[15px] font-semibold text-text-primary underline-offset-4 hover:underline">
            {user.displayName}
          </Link>
          {user.isDayOne && <DayOneBadge />}
          <span className="ml-1 shrink-0">
            <time dateTime={comment.createdAt.toISOString()}>
              {formatDistanceToNow(comment.createdAt, { addSuffix: true }).replace(/^about /, "")}
            </time>
            {comment.editedAt && ", edited"}
          </span>
        </div>
        {mode === "edit" ? (
          <div className="mt-2">
            <CommentBox
              label="Edit your comment"
              initial={comment.body}
              submitLabel="Save"
              mutation={edit}
              onSubmit={(body) => edit.mutate({ commentId: comment.id, body })}
              onCancel={() => {
                edit.reset();
                setMode("read");
              }}
            />
          </div>
        ) : (
          <p className="mt-1 whitespace-pre-line break-words text-base leading-relaxed text-text-primary">{comment.body}</p>
        )}
        {mode === "delete" && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm text-text-secondary">Delete this comment?</span>
            <Button variant="danger" size="sm" className="rounded-sm" loading={remove.isPending} onClick={() => remove.mutate({ commentId: comment.id })}>
              Delete
            </Button>
            <Button variant="ghost" size="sm" className="rounded-sm" onClick={() => setMode("read")}>
              Keep it
            </Button>
          </div>
        )}
        {mode === "read" && (
          <div className="-ml-2 mt-1 flex flex-wrap items-center gap-x-1">
            <CommentLike comment={comment} onSaved={refresh} />
            {comment.isMine && (
              <button type="button" aria-label="Edit your comment" onClick={() => setMode("edit")} className={action}>
                Edit
              </button>
            )}
            {comment.canDelete && (
              <button type="button" aria-label={`Delete ${user.displayName}’s comment`} onClick={() => setMode("delete")} className={action}>
                Delete
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** Quieter than the Like button on an entry, so a thread doesn't fill up with boxes. */
function CommentLike({ comment, onSaved }: { comment: CommentData; onSaved: () => Promise<void> }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: me } = trpc.auth.me.useQuery();
  /** What the viewer has just chosen; null means go by what the server sent. */
  const [chosen, setChosen] = useState<boolean | null>(null);
  const liked = chosen ?? comment.isLiked;
  const count = comment.likeCount + Number(liked) - Number(comment.isLiked);
  const like = trpc.comment.like.useMutation({
    onMutate: ({ liked: next }) => setChosen(next),
    onSuccess: async () => {
      await onSaved();
      setChosen(null);
    },
    onError: () => {
      setChosen(null);
      toast.error("That like didn’t save. Try again in a minute.");
    },
  });

  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={`Like ${comment.user.displayName}’s comment. ${count} ${count === 1 ? "like" : "likes"}`}
      disabled={like.isPending}
      onClick={() => {
        if (!me) {
          toast("Log in to like comments", {
            action: { label: "Log in", onClick: () => router.push(`/login?from=${encodeURIComponent(pathname)}`) },
          });
          return;
        }
        like.mutate({ commentId: comment.id, liked: !liked });
      }}
      className={cn(action, liked && "text-accent-gold hover:text-accent-gold")}
    >
      <Heart className="h-4 w-4" fill={liked ? "currentColor" : "none"} aria-hidden />
      {liked ? "Liked" : "Like"}
      {count > 0 && <span className="tabular-nums">{formatCount(count)}</span>}
    </button>
  );
}

function CommentForm({
  entryId,
  me,
  first,
  by,
}: {
  entryId: string;
  me: { username: string; displayName: string; avatarUrl: string | null };
  first: boolean;
  by: string | null;
}) {
  /** Goes up after each post, which starts a fresh, empty box. */
  const [posted, setPosted] = useState(0);
  const refresh = useRefreshComments(entryId);
  const create = trpc.comment.create.useMutation({
    onSuccess: async () => {
      setPosted((n) => n + 1);
      await refresh();
    },
  });

  return (
    <div className="mt-4 grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3">
      <UserAvatar user={me} size="md" />
      <CommentBox
        key={posted}
        label="Your comment"
        placeholder={by && first ? `Say something to ${by}` : "Add a comment"}
        submitLabel="Post comment"
        mutation={create}
        onSubmit={(body) => create.mutate({ entryId, body })}
      />
    </div>
  );
}

/** The text box for writing a comment or changing one. */
function CommentBox({
  label,
  placeholder,
  initial = "",
  submitLabel,
  mutation,
  onSubmit,
  onCancel,
}: {
  label: string;
  placeholder?: string;
  initial?: string;
  submitLabel: string;
  mutation: {
    isPending: boolean;
    isError: boolean;
    error: { message: string; data?: { code: string } | null } | null;
    reset: () => void;
  };
  onSubmit: (body: string) => void;
  /** Given when changing a comment that's already there. */
  onCancel?: () => void;
}) {
  const id = useId();
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initial);
  const { isError, error, isPending } = mutation;
  const left = COMMENT_MAX - text.trim().length;
  const ready = text.trim() !== "" && left >= 0 && !isPending;
  const editing = onCancel !== undefined;

  // Editing starts with the cursor at the end of what's there.
  useEffect(() => {
    if (!editing) return;
    boxRef.current?.focus();
    boxRef.current?.setSelectionRange(initial.length, initial.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <form
      className="min-w-0"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onSubmit(text);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        ref={boxRef}
        id={id}
        rows={text || editing ? 3 : 1}
        value={text}
        placeholder={placeholder}
        aria-invalid={isError || left < 0}
        aria-describedby={`${id}-note`}
        onChange={(e) => {
          setText(e.target.value);
          if (isError) mutation.reset();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            if (ready) onSubmit(text);
          } else if (e.key === "Escape") {
            onCancel?.();
          }
        }}
        className="block w-full resize-y rounded-sm border border-border-default bg-bg-elevated px-3.5 py-2.5 text-base leading-relaxed text-text-primary transition-colors placeholder:text-text-secondary hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2.5">
        <p id={`${id}-note`} role={isError ? "alert" : undefined} className={isError || left < 0 ? "text-sm text-error" : "text-sm text-text-secondary"}>
          {isError
            ? error?.data && error.data.code !== "INTERNAL_SERVER_ERROR"
              ? error.message
              : `Your comment didn’t ${editing ? "save" : "post"}. Try again in a minute.`
            : left < 0
              ? `${-left} too many characters`
              : left <= 100
                ? `${left} characters left`
                : ""}
        </p>
        {(text || editing) && (
          <div className="ml-auto flex gap-2">
            {onCancel && (
              <Button type="button" variant="ghost" className="h-10 rounded-sm" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button type="submit" className="h-10 rounded-sm font-semibold" loading={isPending} disabled={!ready}>
              {submitLabel}
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}
