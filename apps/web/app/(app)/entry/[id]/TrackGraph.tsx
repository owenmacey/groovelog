import { cn, formatRating } from "@/lib/utils";
import { favouriteScore, type EntryTrack } from "./EntryTracklist";

/** The album's shape at a glance: one bar per track, first to last, as tall as its rating. */
export function TrackGraph({ tracks, className }: { tracks: EntryTrack[]; className?: string }) {
  const rated = tracks.filter((t) => t.rating !== null).length;
  // A few bars and a long gap isn't a shape yet.
  if (rated < 3 || rated < tracks.length / 2) return null;
  const favourite = favouriteScore(tracks);

  return (
    <div className={className}>
      <p className="text-xs font-medium text-text-secondary">Rating for each track</p>
      <div
        role="img"
        aria-label={`Bar graph of track ratings in album order, ${rated} of ${tracks.length} rated`}
        className={cn("mt-2 flex h-16 items-end border-b border-border-strong lg:h-20", tracks.length > 24 ? "gap-px" : "gap-[3px]")}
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
      <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-text-secondary">
        <span>1</span>
        <span>{tracks.length}</span>
      </div>
    </div>
  );
}
