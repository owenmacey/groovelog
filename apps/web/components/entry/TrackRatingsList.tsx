import { X } from "lucide-react";
import { HalfStarRating } from "@/components/rating/HalfStarRating";

export interface TrackItem {
  id: string;
  spotifyId: string;
  title: string;
  trackNumber: number;
  discNumber: number;
  durationMs: number;
}

/** Every track with stars to rate it. Looks like the tracklists elsewhere on the site. */
export function TrackRatingsList({
  tracks,
  ratings,
  onRate,
}: {
  tracks: TrackItem[];
  /** Spotify id → rating (1–10). */
  ratings: Map<string, number>;
  /** A rating of 0 clears it. */
  onRate: (trackSpotifyId: string, rating: number) => void;
}) {
  const discs = Array.from(new Set(tracks.map((t) => t.discNumber))).sort((a, b) => a - b);

  return (
    <div className="space-y-8">
      {discs.map((disc) => (
        <div key={disc}>
          {discs.length > 1 && <h4 className="mb-2 text-sm font-semibold text-text-secondary">Disc {disc}</h4>}
          <ol className="border-t border-border-default">
            {tracks
              .filter((t) => t.discNumber === disc)
              .map((t) => {
                const rating = ratings.get(t.spotifyId) ?? null;
                return (
                  <li key={t.spotifyId} className="flex min-h-12 items-center gap-x-2 border-b border-border-default sm:gap-x-3">
                    <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-text-secondary sm:w-7">
                      {String(t.trackNumber).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 break-words py-2 text-[15px] leading-snug text-text-primary">{t.title}</span>
                    <HalfStarRating value={rating} onChange={(raw) => onRate(t.spotifyId, raw)} size="md" className="shrink-0" />
                    {/* Always takes up its space, so the stars don't move when a rating appears. */}
                    <button
                      type="button"
                      aria-label={`Clear your rating for ${t.title}`}
                      onClick={() => onRate(t.spotifyId, 0)}
                      className={`-mr-2 inline-flex h-10 w-8 shrink-0 items-center justify-center rounded-sm text-text-secondary transition-colors hover:text-text-primary ${rating === null ? "invisible" : ""}`}
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                );
              })}
          </ol>
        </div>
      ))}
    </div>
  );
}
