import { cn, formatRating } from "@/lib/utils";

export type RatedTrack = { id: string; title: string; rating: number | null };

/**
 * The top score, if it picks out favourites: gold only means something when a few tracks share it.
 * Null when nothing is rated or more than three tracks tie.
 */
export function favouriteScore(tracks: { rating: number | null }[]): number | null {
  const top = Math.max(0, ...tracks.map((t) => t.rating ?? 0));
  return top > 0 && tracks.filter((t) => t.rating === top).length <= 3 ? top : null;
}

/** Whether enough of the album is rated for its bars to show a shape, not a few bars and a gap. */
export function hasShape(tracks: { rating: number | null }[]): boolean {
  const rated = tracks.filter((t) => t.rating !== null).length;
  return rated >= 3 && rated >= tracks.length / 2;
}

/** One bar per track in album order, as tall as its rating. Set the height with `className`. */
export function TrackBars({ tracks, className }: { tracks: RatedTrack[]; className?: string }) {
  const favourite = favouriteScore(tracks);
  const rated = tracks.filter((t) => t.rating !== null).length;

  return (
    <div
      role="img"
      aria-label={`Bar graph of track ratings in album order, ${rated} of ${tracks.length} rated`}
      className={cn("flex items-end border-b border-border-strong", tracks.length > 24 ? "gap-px" : "gap-[3px]", className)}
    >
      {tracks.map((t) => (
        <div
          key={t.id}
          title={`${t.title}: ${t.rating === null ? "not rated" : formatRating(t.rating)}`}
          className="group flex h-full min-w-0 flex-1 items-end"
        >
          <div
            className={cn(
              "w-full transition-colors",
              t.rating === null
                ? "bg-border-strong"
                : t.rating === favourite
                  ? "bg-accent-gold"
                  : "bg-accent-gold-dim group-hover:bg-accent-gold"
            )}
            style={{ height: t.rating === null ? 2 : `${t.rating * 10}%` }}
          />
        </div>
      ))}
    </div>
  );
}
