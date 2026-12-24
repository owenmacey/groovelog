import Link from "next/link";
import { formatDurationMs, formatRating } from "@/lib/utils";

type AlbumTrack = {
  track: { id: string; spotifyId: string; title: string; trackNumber: number; discNumber: number; durationMs: number };
  avgRating: number | null;
};

/** The album's tracks with members' average for each. The column goes when no track has a rating. */
export function AlbumTracklist({ tracks }: { tracks: AlbumTrack[] }) {
  const discs = Array.from(new Set(tracks.map((t) => t.track.discNumber))).sort((a, b) => a - b);
  const anyRated = tracks.some((t) => t.avgRating !== null);

  return (
    <div className="space-y-8">
      {discs.map((disc, i) => (
        <div key={disc}>
          <div className="flex items-end justify-between pb-2 text-sm text-text-secondary">
            <h3 className="font-semibold">{discs.length > 1 && `Disc ${disc}`}</h3>
            {anyRated && i === 0 && <p>Average rating</p>}
          </div>
          <ol className="border-t border-border-default">
            {tracks
              .filter((t) => t.track.discNumber === disc)
              .map(({ track, avgRating }) => (
                <li
                  key={track.id}
                  className="flex min-h-11 items-center gap-x-3 border-b border-border-default"
                >
                  <span className="w-7 shrink-0 font-mono text-xs tabular-nums text-text-secondary">{String(track.trackNumber).padStart(2, "0")}</span>
                  <Link
                    href={`/track/${track.spotifyId}`}
                    className="min-w-0 flex-1 break-words py-2 text-[15px] leading-snug text-text-primary underline-offset-4 hover:underline"
                  >
                    {track.title}
                  </Link>
                  <span className="hidden font-mono text-xs tabular-nums text-text-secondary sm:block">{formatDurationMs(track.durationMs)}</span>
                  {anyRated && (
                    <span className="w-10 shrink-0 text-right text-[15px] font-semibold text-text-primary sm:w-14">
                      {avgRating !== null ? (
                        formatRating(avgRating)
                      ) : (
                        <>
                          <span aria-hidden="true" className="font-normal text-text-secondary">–</span>
                          <span className="sr-only">No ratings</span>
                        </>
                      )}
                    </span>
                  )}
                </li>
              ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
