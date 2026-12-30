"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

/**
 * Liking an entry. The count changes straight away and goes back if saving fails.
 * `entryId` may change while it's mounted, as it does when someone swipes through a post of several albums.
 */
export function useLike({ entryId, isLiked, likeCount }: { entryId: string; isLiked: boolean; likeCount: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  /** What the viewer has just chosen, and for which entry; otherwise go by what the server sent. */
  const [chosen, setChosen] = useState<{ entryId: string; liked: boolean } | null>(null);

  const liked = chosen?.entryId === entryId ? chosen.liked : isLiked;
  const count = likeCount + Number(liked) - Number(isLiked);

  const like = trpc.entry.like.useMutation({
    onSuccess: (result, sent) => {
      setChosen((now) => (now?.entryId === sent.entryId ? { entryId: sent.entryId, liked: result.liked } : now));
      const update = <T extends { isLiked: boolean; likeCount: number }>(old: T): T => ({
        ...old,
        isLiked: result.liked,
        likeCount: old.likeCount + Number(result.liked) - Number(old.isLiked),
      });
      // The entry page draws this button twice (phone and desktop), so both read the saved copy.
      utils.entry.getEntry.setData({ entryId: sent.entryId }, (old) => old && update(old));
      // So it's still right when someone comes back to the feed.
      for (const scope of ["following", "everyone"] as const) {
        utils.feed.list.setInfiniteData({ scope }, (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              items: page.items.map((post) => {
                if (post.kind === "group") return { ...post, entries: post.entries.map((e) => (e.id === sent.entryId ? update(e) : e)) };
                return post.id === sent.entryId ? { ...post, entry: update(post.entry) } : post;
              }),
            })),
          }
        );
      }
      // Fetch again on the next visit, not now: the list is sorted by likes and would jump.
      void utils.entry.listAlbumEntries.invalidate(undefined, { refetchType: "none" });
    },
    onError: (err, sent) => {
      setChosen((now) => (now?.entryId === sent.entryId ? null : now));
      toast.error(err.data?.code === "FORBIDDEN" ? err.message : "That like didn’t save. Try again in a minute.");
    },
  });

  /** Likes it, or takes the like back. Asks visitors to log in. */
  function toggle() {
    if (like.isPending) return;
    if (!me) {
      toast("Log in to like entries", {
        action: { label: "Log in", onClick: () => router.push(`/login?from=${encodeURIComponent(pathname)}`) },
      });
      return;
    }
    setChosen({ entryId, liked: !liked });
    like.mutate({ entryId });
  }

  return { liked, count, toggle, isPending: like.isPending, canLike: !!me };
}
