import { TrackBars, hasShape, type RatedTrack } from "@/components/entry/TrackBars";

/** The album's shape at a glance, labelled so a first-time visitor knows what the bars are. */
export function TrackGraph({ tracks, className }: { tracks: RatedTrack[]; className?: string }) {
  if (!hasShape(tracks)) return null;

  return (
    <div className={className}>
      <p className="text-xs font-medium text-text-secondary">Rating for each track</p>
      <TrackBars tracks={tracks} className="mt-2 h-16 lg:h-20" />
      <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-text-secondary">
        <span>1</span>
        <span>{tracks.length}</span>
      </div>
    </div>
  );
}
