import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { formatCount, formatRating } from "@/lib/utils";

/** The big gold number on album and song pages: what members as a whole gave it. */
export function MemberScore({ avgRating, ratingCount }: { avgRating: number; ratingCount: number }) {
  return (
    <div>
      <p className="text-sm font-medium text-text-secondary">{ratingCount === 1 ? "Rating" : "Average rating"}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-display text-6xl font-extrabold leading-none tracking-[-0.03em] text-accent-gold">
          {formatRating(avgRating)}
        </span>
        <div>
          <span aria-hidden="true">
            <HalfStarRating value={Math.round(avgRating)} readOnly size="md" />
          </span>
          <p className="text-sm text-text-secondary">
            from {formatCount(ratingCount)} {ratingCount === 1 ? "member" : "members"}
          </p>
        </div>
      </div>
    </div>
  );
}
