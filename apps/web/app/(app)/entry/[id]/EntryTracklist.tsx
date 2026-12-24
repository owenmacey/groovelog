import Link from "next/link";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { cn, formatRating } from "@/lib/utils";

export type EntryTrack = {
  id: string;
  spotifyId: string;
  title: string;
  trackNumber: number;
  discNumber: number;
  rating: number | null;
};

/**
 * The top score, if it picks out favourites: gold only means something when a few tracks share it.
 * Null when nothing is rated or more than three tracks tie.
 */
export function favouriteScore(tracks: EntryTrack[]): number | null {
  const top = Math.max(0, ...tracks.map((t) => t.rating ?? 0));
  return top > 0 && tracks.filter((t) => t.rating === top).length <= 3 ? top : null;
}

/** Every track on the album with this member's rating; tracks they skipped say so. */
export function EntryTracklist({ tracks }: { tracks: EntryTrack[] }) {
  const discs = Array.from(new Set(tracks.map((t) => t.discNumber)));
  const favourite = favouriteScore(tracks);

  return (
    <div className="space-y-8">
      {discs.map((disc) => (
        <div key={disc}>
          {discs.length > 1 && <h3 className="mb-2 text-sm font-semibold text-text-secondary">Disc {disc}</h3>}
          <ol className="border-t border-border-default">
            {tracks
              .filter((t) => t.discNumber === disc)
              .map((t) => {
                const isTop = t.rating !== null && t.rating === favourite;
                return (
                  <li
                    key={t.id}
                    className="grid min-h-11 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-border-default"
                  >
                    <span className="font-mono text-xs tabular-nums text-text-secondary">{String(t.trackNumber).padStart(2, "0")}</span>
                    <Link
                      href={`/track/${t.spotifyId}`}
                      className={cn(
                        "py-2 text-[15px] leading-snug underline-offset-4 hover:underline",
                        isTop ? "font-semibold text-accent-gold" : t.rating === null ? "text-text-secondary" : "text-text-primary"
                      )}
                    >
                      {t.title}
                    </Link>
                    {t.rating === null ? (
                      <span className="text-sm text-text-secondary">Not rated</span>
                    ) : (
                      <span className="flex items-center gap-3">
                        <span aria-hidden="true">
                          <HalfStarRating value={t.rating} readOnly size="sm" />
                        </span>
                        <span className={cn("w-7 text-right text-[15px] font-semibold", isTop ? "text-accent-gold" : "text-text-primary")}>
                          {formatRating(t.rating)}
                        </span>
                      </span>
                    )}
                  </li>
                );
              })}
          </ol>
        </div>
      ))}
    </div>
  );
}
