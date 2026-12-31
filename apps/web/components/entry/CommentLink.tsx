import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { formatCount } from "@/lib/utils";

/** Sits beside the Like button and opens an entry at its comments, with the cursor in the box. */
export function CommentLink({ entryId, count, by, className = "" }: { entryId: string; count: number; by: string; className?: string }) {
  return (
    <Link
      href={`/entry/${entryId}#write`}
      aria-label={`Comment on ${by}’s entry. ${count} ${count === 1 ? "comment" : "comments"}`}
      className={`inline-flex h-10 items-center gap-2 rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong ${className}`}
    >
      <MessageCircle className="h-4 w-4" aria-hidden />
      Comment
      {count > 0 && <span className="tabular-nums">{formatCount(count)}</span>}
    </Link>
  );
}
