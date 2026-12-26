import Link from "next/link";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { favouriteScore } from "@/components/entry/TrackBars";
import { cn, formatRating } from "@/lib/utils";

export type EntryTrack = {
  id: string;
  spotifyId: string;
  title: string;
  trackNumber: number;
  discNumber: number;
  rating: number | null;
  /** They chose it for the top five on their profile. */
  inTopFive: boolean;
};

/** Every track on the album with this member's rating; tracks they skipped say so. */
export function EntryTracklist({ tracks, favouriteId }: { tracks: EntryTrack[]; favouriteId: string | null }) {
  const discs = Array.from(new Set(tracks.map((t) => t.discNumber)));
  const topScore = favouriteScore(tracks);

  return (
    <div className="space-y-8">
      {discs.map((disc) => (
        <div key={disc}>
          {discs.length > 1 && <h3 className="mb-2 text-sm font-semibold text-text-secondary">Disc {disc}</h3>}
          <ol className="border-t border-border-default">
            {tracks
              .filter((t) => t.discNumber === disc)
              .map((t) => {
                const isTop = t.rating !== null && t.rating === topScore;
                const isFavourite = t.id === favouriteId;
                // The song they picked takes the gold title. With no pick, it goes to the top rated.
                const isGold = favouriteId ? isFavourite : isTop;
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
                        t.inTopFive ? "font-semibold text-accent-sage" : isGold ? "font-semibold text-accent-gold" : t.rating === null ? "text-text-secondary" : "text-text-primary"
                      )}
                    >
                      {t.title}
                      {t.inTopFive && <span className="ml-2 whitespace-nowrap text-xs font-semibold">Top 5</span>}
                      {isFavourite && <span className="ml-2 whitespace-nowrap text-xs font-semibold text-accent-gold">Favourite</span>}
                    </Link>
                    {t.rating === null ? (
                      <span className="text-sm text-text-secondary">Not rated</span>
                    ) : (
                      <span className="flex items-center gap-3">
                        <span aria-hidden="true">
                          <HalfStarRating value={t.rating} size="sm" />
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
