"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn, formatCount } from "@/lib/utils";

/** Like or unlike an entry. The count changes straight away and goes back if saving fails. */
export function LikeButton({
  entryId,
  isLiked,
  likeCount,
  by,
  className,
}: {
  entryId: string;
  isLiked: boolean;
  likeCount: number;
  /** Whose entry it is, for screen readers. */
  by: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  /** What the viewer has just chosen; null means go by what the server sent. */
  const [chosen, setChosen] = useState<boolean | null>(null);

  const liked = chosen ?? isLiked;
  const count = likeCount + Number(liked) - Number(isLiked);

  const like = trpc.entry.like.useMutation({
    onMutate: () => setChosen(!liked),
    onSuccess: (result) => {
      setChosen(result.liked);
      // The entry page draws this button twice (phone and desktop), so both read the saved copy.
      utils.entry.getEntry.setData({ entryId }, (old) =>
        old && { ...old, isLiked: result.liked, likeCount: old.likeCount + Number(result.liked) - Number(old.isLiked) }
      );
      // So it's still right when someone comes back to the feed.
      for (const scope of ["following", "everyone"] as const) {
        utils.feed.list.setInfiniteData({ scope }, (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              items: page.items.map((post) => {
                if (post.kind !== "entry" || post.id !== entryId) return post;
                const { isLiked: was, likeCount: before } = post.entry;
                return { ...post, entry: { ...post.entry, isLiked: result.liked, likeCount: before + Number(result.liked) - Number(was) } };
              }),
            })),
          }
        );
      }
      // Fetch again on the next visit, not now: the list is sorted by likes and would jump.
      void utils.entry.listAlbumEntries.invalidate(undefined, { refetchType: "none" });
    },
    onError: (err) => {
      setChosen(null);
      toast.error(err.data?.code === "FORBIDDEN" ? err.message : "That like didn’t save. Try again in a minute.");
    },
  });

  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={`Like ${by}’s entry. ${count} ${count === 1 ? "like" : "likes"}`}
      disabled={like.isPending}
      onClick={() => {
        if (!me) {
          toast("Log in to like entries", {
            action: { label: "Log in", onClick: () => router.push(`/login?from=${encodeURIComponent(pathname)}`) },
          });
          return;
        }
        like.mutate({ entryId });
      }}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong",
        liked && "text-accent-gold",
        className
      )}
    >
      <Heart className="h-4 w-4" fill={liked ? "currentColor" : "none"} aria-hidden />
      {liked ? "Liked" : "Like"}
      {count > 0 && <span className="tabular-nums">{formatCount(count)}</span>}
    </button>
  );
}
