import { Pause, Play, X } from "lucide-react";
import { RatingInput } from "@/components/rating/RatingInput";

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
  onPlay,
  playingId,
  openId,
}: {
  tracks: TrackItem[];
  /** Spotify id → rating (1–10). */
  ratings: Map<string, number>;
  /** A rating of 0 clears it. */
  onRate: (trackSpotifyId: string, rating: number) => void;
  /** Plays a song's preview, or pauses it. */
  onPlay: (track: TrackItem) => void;
  /** The song that's playing now. */
  playingId: string | null;
  /** The song in the player, playing or not. */
  openId: string | null;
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
                  <li
                    key={t.spotifyId}
                    // On phones the stars get their own line, so they can be big enough for a thumb.
                    className="grid min-h-12 grid-cols-[1.5rem_minmax(0,1fr)_3rem] items-center gap-x-1 border-b border-border-default sm:grid-cols-[1.75rem_minmax(0,1fr)_auto_2rem] sm:gap-x-2"
                  >
                    <span className="font-mono text-xs tabular-nums text-text-secondary">
                      {String(t.trackNumber).padStart(2, "0")}
                    </span>
                    {/* The title is part of the button, so there's plenty to tap. */}
                    <button
                      type="button"
                      aria-label={`${playingId === t.spotifyId ? "Pause" : "Play"} a preview of ${t.title}`}
                      onClick={() => onPlay(t)}
                      className={`flex min-h-12 w-full min-w-0 touch-manipulation items-center rounded-sm text-left transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold ${openId === t.spotifyId ? "text-text-primary" : "text-text-secondary"}`}
                    >
                      <span className="inline-flex w-11 shrink-0 justify-center sm:w-10">
                        {playingId === t.spotifyId ? (
                          <Pause className="h-5 w-5 fill-current sm:h-4 sm:w-4" aria-hidden />
                        ) : (
                          <Play className="h-5 w-5 fill-current sm:h-4 sm:w-4" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 break-words py-2 text-[15px] leading-snug text-text-primary">{t.title}</span>
                    </button>
                    <RatingInput
                      label={`Your rating for ${t.title}`}
                      value={rating}
                      onChange={(raw) => onRate(t.spotifyId, raw)}
                      className="col-span-2 col-start-2 row-start-2 ml-1.5 pb-1.5 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:ml-0 sm:pb-0"
                    />
                    {/* Always takes up its space, so the stars don't move when a rating appears. */}
                    <button
                      type="button"
                      aria-label={`Clear your rating for ${t.title}`}
                      onClick={() => onRate(t.spotifyId, 0)}
                      className={`col-start-3 row-start-1 inline-flex h-12 w-12 items-center sm:col-start-4 sm:h-10 sm:w-8 justify-center rounded-sm text-text-secondary transition-colors hover:text-text-primary ${rating === null ? "invisible" : ""}`}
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
