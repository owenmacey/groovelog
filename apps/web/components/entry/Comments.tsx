"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { formatDistanceToNow } from "date-fns";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { COMMENT_MAX } from "@groovelog/validators";
import { DayOneBadge } from "@/components/social/DayOneBadge";
import { UserAvatar } from "@/components/social/UserAvatar";
import { Button } from "@/components/ui/Button";
import { LEGAL } from "@/lib/legal";
import { trpc } from "@/lib/trpc";
import { cn, formatCount } from "@/lib/utils";

type ApiError = { message: string; data?: { code: string } | null } | null;

/** What the server said, unless it broke or couldn't be reached. */
const errorText = (err: ApiError, otherwise: string) => (err?.data && err.data.code !== "INTERNAL_SERVER_ERROR" ? err.message : otherwise);

type ThreadData = inferRouterOutputs<AppRouter>["comment"]["list"]["items"][number];
type AnyComment = ThreadData["replies"][number];
type CommentData = Extract<AnyComment, { state: "shown" }>;

type TopComment = NonNullable<Extract<inferRouterOutputs<AppRouter>["feed"]["list"]["items"][number], { kind: "entry" }>["entry"]["topComment"]>;

/**
 * The comment a feed post shows, chosen the way `feed.list` does: most liked, then newest.
 * `before` stays in the running if it's further back than what's loaded.
 */
function pickTop(threads: ThreadData[], before: TopComment | null, hasMore: boolean): TopComment | null {
  const shown = threads.flatMap((c) =>
    c.state === "shown" && !c.underReview
      ? [{ id: c.id, body: c.body, createdAt: c.createdAt, likeCount: c.likeCount, username: c.user.username, displayName: c.user.displayName }]
      : []
  );
  if (before && !threads.some((c) => c.id === before.id) && hasMore) shown.push(before);
  return shown.sort((a, b) => b.likeCount - a.likeCount || b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}

/** Marks everything that shows a comment count as out of date. */
function useRefreshComments(entryId: string) {
  const utils = trpc.useUtils();
  return async () => {
    void utils.entry.listAlbumEntries.invalidate(undefined, { refetchType: "none" });
    await utils.comment.list.invalidate({ entryId });
    // The feed may be on screen, with its own count beside the comment button.
    const pages = utils.comment.list.getInfiniteData({ entryId })?.pages;
    const commentCount = pages?.[0]?.count;
    if (pages && commentCount !== undefined) {
      const threads = pages.flatMap((p) => p.items);
      const update = <T extends { commentCount: number; topComment: TopComment | null }>(e: T): T => ({
        ...e,
        commentCount,
        topComment: pickTop(threads, e.topComment, pages.at(-1)?.nextCursor !== undefined),
      });
      for (const scope of ["following", "everyone"] as const) {
        utils.feed.list.setInfiniteData({ scope }, (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              items: page.items.map((post) => {
                if (post.kind === "group") return { ...post, entries: post.entries.map((e) => (e.id === entryId ? update(e) : e)) };
                return post.id === entryId ? { ...post, entry: update(post.entry) } : post;
              }),
            })),
          }
        );
      }
    }
    void utils.feed.list.invalidate(undefined, { refetchType: "none" });
  };
}

/**
 * The conversation under an entry. `by` is whose entry it is, or null when it's your own.
 * `inFeed` is for opening it under a post: no big heading, and it comes into view by itself.
 * `writing` puts the cursor in the box. On an entry's own page, a link ending in #write does the same.
 */
export function Comments({ entryId, by, inFeed = false, writing = false }: { entryId: string; by: string | null; inFeed?: boolean; writing?: boolean }) {
  const { data: me, isLoading: meLoading } = trpc.auth.me.useQuery();
  const query = trpc.comment.list.useInfiniteQuery({ entryId }, { getNextPageParam: (page) => page.nextCursor });
  // The first page holds the newest, so later pages go on top.
  const comments = Array.from(
    new Map((query.data ? [...query.data.pages].reverse() : []).flatMap((p) => p.items).map((c) => [c.id, c])).values()
  );
  const count = query.data?.pages[0]?.count ?? 0;

  // The page is filled in after it opens, so a link to #comments, or to one comment, has to scroll itself.
  const sectionRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const loaded = !query.isLoading;
  const [cameToWrite, setCameToWrite] = useState(false);
  useEffect(() => {
    if (inFeed) {
      if (!loaded) return;
      // The comments have just pushed the box down. The middle of the screen is clear of a phone's keyboard.
      if (formRef.current?.contains(document.activeElement)) formRef.current.scrollIntoView({ block: "center" });
      else sectionRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    const { hash } = window.location;
    if (loaded && hash === "#write") {
      setCameToWrite(true);
      sectionRef.current?.scrollIntoView();
      return;
    }
    if (!loaded || !/^#comment(s$|-)/.test(hash)) return;
    // One from further back isn't on the page yet, so start at the top of the comments.
    (document.getElementById(hash.slice(1)) ?? sectionRef.current)?.scrollIntoView();
  }, [loaded, inFeed]);

  return (
    <section ref={sectionRef} id={inFeed ? undefined : "comments"} aria-label="Comments" className={inFeed ? "mt-3 scroll-mb-4 scroll-mt-20 border-t border-border-default pt-1" : "mt-12 max-w-[42rem] scroll-mt-20"}>
      <h2 className={inFeed ? "sr-only" : "font-display text-xl font-bold tracking-[-0.01em]"}>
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
                <Thread key={c.id} thread={c} entryId={entryId} />
              ))}
            </ul>
          )}
        </>
      )}

      {/* In the feed the box is there from the start, so it can take the cursor before the comments arrive. */}
      {(loaded ? !query.isError || comments.length > 0 : inFeed && !!me) && (
        <>
          {me?.bannedAt ? (
            <p className="mt-4 text-text-secondary">
              Your account is blocked from posting. If you think that’s a mistake, write to{" "}
              <a href={`mailto:${LEGAL.contactEmail}`} className="text-text-primary underline underline-offset-4">
                {LEGAL.contactEmail}
              </a>
              .
            </p>
          ) : me ? (
            <CommentForm formRef={formRef} entryId={entryId} me={me} first={loaded && count === 0} by={by} writing={writing || cameToWrite} />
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

const action =
  "inline-flex h-9 items-center gap-1.5 rounded-sm px-2 text-sm text-text-secondary underline-offset-4 transition-colors hover:text-text-primary";

/** A comment and the replies to it. */
function Thread({ thread, entryId }: { thread: ThreadData; entryId: string }) {
  const [replyingTo, setReplyingTo] = useState<CommentData | null>(null);
  const refresh = useRefreshComments(entryId);
  const create = trpc.comment.create.useMutation({
    onSuccess: async () => {
      await refresh();
      setReplyingTo(null);
    },
  });
  const startReply = (comment: CommentData) => {
    create.reset();
    setReplyingTo(comment);
  };
  const cancel = () => {
    create.reset();
    setReplyingTo(null);
  };

  return (
    <li className="py-4">
      <Comment comment={thread} entryId={entryId} onReply={startReply} />
      {(thread.replies.length > 0 || replyingTo) && (
        <div className="ml-[3.25rem] mt-2 border-l border-border-default pl-3 sm:pl-4">
          {thread.replies.length > 0 && (
            <ul>
              {thread.replies.map((reply) => (
                <li key={reply.id} className="py-2">
                  <Comment comment={reply} entryId={entryId} onReply={startReply} small />
                </li>
              ))}
            </ul>
          )}
          {replyingTo && (
            <div className="py-2">
              <CommentBox
                key={replyingTo.id}
                label={`Your reply to ${replyingTo.user.displayName}`}
                placeholder={`Reply to ${replyingTo.user.displayName}`}
                // Replies all sit in one list, so answering one of them says who it's for.
                initial={replyingTo.id === thread.id ? "" : `@${replyingTo.user.username} `}
                submitLabel="Reply"
                mutation={create}
                onSubmit={(body) => create.mutate({ entryId, body, replyTo: replyingTo.id })}
                onCancel={cancel}
              />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Comment({ comment, ...rest }: { comment: AnyComment; entryId: string; onReply: (comment: CommentData) => void; small?: boolean }) {
  // Still there because people replied to it.
  if (comment.state !== "shown") {
    return (
      <p className="text-text-secondary">
        {comment.state === "deleted" ? "This comment was deleted." : "This comment was reported and is hidden until it’s been checked."}
      </p>
    );
  }
  return <ShownComment comment={comment} {...rest} />;
}

function ShownComment({
  comment,
  entryId,
  onReply,
  small = false,
}: {
  comment: CommentData;
  entryId: string;
  onReply: (comment: CommentData) => void;
  small?: boolean;
}) {
  const { user, underReview } = comment;
  const { data: me } = trpc.auth.me.useQuery();
  const canPost = me && !me.bannedAt && !underReview;
  const [mode, setMode] = useState<"read" | "edit" | "delete" | "report">("read");
  const refresh = useRefreshComments(entryId);
  const remove = trpc.comment.delete.useMutation({
    onSuccess: refresh,
    onError: () => toast.error("That comment didn’t delete. Try again in a minute."),
  });
  const report = trpc.comment.report.useMutation({
    onSuccess: async ({ hidden }) => {
      toast.success(hidden ? "Thanks. It’s hidden until it’s been checked." : "Thanks. That one has already been checked, and it’s staying up.");
      setMode("read");
      await refresh();
    },
    onError: (err) => toast.error(errorText(err, "That report didn’t send. Try again in a minute.")),
  });
  const edit = trpc.comment.edit.useMutation({
    onSuccess: async () => {
      await refresh();
      setMode("read");
    },
  });

  return (
    <div id={`comment-${comment.id}`} className={cn("grid scroll-mt-20 gap-x-3", small ? "grid-cols-[1.75rem_minmax(0,1fr)]" : "grid-cols-[2.5rem_minmax(0,1fr)]")}>
      <Link href={`/user/${user.username}`} tabIndex={-1} aria-hidden="true">
        <UserAvatar user={user} size={small ? "sm" : "md"} />
      </Link>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-sm text-text-secondary">
          <Link href={`/user/${user.username}`} className="truncate text-[15px] font-semibold text-text-primary underline-offset-4 hover:underline">
            {user.displayName}
          </Link>
          {user.isDayOne && <DayOneBadge />}
          <span className="ml-1 shrink-0">
            {/* The wording can tick over between the server drawing it and the browser. */}
            <time dateTime={comment.createdAt.toISOString()} suppressHydrationWarning>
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
        {underReview && (
          <p className="mt-1.5 text-sm text-text-secondary">Someone reported this. Only you can see it until it’s been checked.</p>
        )}
        {mode === "report" && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="mr-1 w-full text-sm text-text-secondary">Report this comment? It’ll be hidden until it’s been checked.</span>
            <Button variant="danger" size="sm" className="rounded-sm" loading={report.isPending} onClick={() => report.mutate({ commentId: comment.id })}>
              Report
            </Button>
            <Button variant="ghost" size="sm" className="rounded-sm" onClick={() => setMode("read")}>
              Cancel
            </Button>
          </div>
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
            {!underReview && <CommentLike comment={comment} onSaved={refresh} />}
            {canPost && (
              <button type="button" aria-label={`Reply to ${user.displayName}`} onClick={() => onReply(comment)} className={action}>
                Reply
              </button>
            )}
            {canPost && comment.isMine && (
              <button type="button" aria-label="Edit your comment" onClick={() => setMode("edit")} className={action}>
                Edit
              </button>
            )}
            {comment.canDelete && (
              <button type="button" aria-label={`Delete ${user.displayName}’s comment`} onClick={() => setMode("delete")} className={action}>
                Delete
              </button>
            )}
            {canPost && !comment.isMine && (
              <button type="button" aria-label={`Report ${user.displayName}’s comment`} onClick={() => setMode("report")} className={action}>
                Report
              </button>
            )}
          </div>
        )}
      </div>
    </div>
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
    onError: (err) => {
      setChosen(null);
      toast.error(errorText(err, "That like didn’t save. Try again in a minute."));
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
  formRef,
  entryId,
  me,
  first,
  by,
  writing,
}: {
  formRef: React.RefObject<HTMLDivElement>;
  entryId: string;
  me: { username: string; displayName: string; avatarUrl: string | null };
  first: boolean;
  by: string | null;
  writing: boolean;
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

  // Here rather than in the box, which is replaced after each post and shouldn't take the cursor again.
  useLayoutEffect(() => {
    if (writing) formRef.current?.querySelector("textarea")?.focus();
  }, [writing, formRef]);

  return (
    <div ref={formRef} className="mt-4 grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3">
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
    error: ApiError;
    reset: () => void;
  };
  onSubmit: (body: string) => void;
  /** Given for boxes that open when asked for: changing a comment, or replying to one. */
  onCancel?: () => void;
}) {
  const id = useId();
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initial);
  const { isError, error, isPending } = mutation;
  const left = COMMENT_MAX - text.trim().length;
  const ready = text.trim() !== "" && left >= 0 && !isPending;
  const opened = onCancel !== undefined;

  // Starts with the cursor at the end of what's there.
  useEffect(() => {
    if (!opened) return;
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
        rows={text || opened ? 3 : 1}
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
            ? errorText(error, "Your comment didn’t save. Try again in a minute.")
            : left < 0
              ? `${-left} too many characters`
              : left <= 100
                ? `${left} characters left`
                : ""}
        </p>
        {(text || opened) && (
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
