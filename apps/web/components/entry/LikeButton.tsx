"use client";

import { Heart } from "lucide-react";
import { cn, formatCount } from "@/lib/utils";
import { useLike } from "./useLike";

/** Like or unlike an entry. */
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
  const { liked, count, toggle, isPending } = useLike({ entryId, isLiked, likeCount });

  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={`Like ${by}’s entry. ${count} ${count === 1 ? "like" : "likes"}`}
      disabled={isPending}
      onClick={toggle}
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
