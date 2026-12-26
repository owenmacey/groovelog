import { Check } from "lucide-react";

/** Goes on the link or button around a `WallCover`. */
export const wallCoverClass =
  "group relative block aspect-square w-full overflow-hidden bg-bg-surface focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold";

/** One cover on a wall of albums: the title slides up on hover, and albums in your log or drafts are marked. */
export function WallCover({
  album,
  logged,
  draft = false,
  eager,
}: {
  album: { title: string; artist: string; coverUrl: string };
  logged: boolean;
  draft?: boolean;
  /** Load straight away: for the covers on the first screen. */
  eager: boolean;
}) {
  return (
    <>
      {/* Already the right size (300px) from Spotify, so it skips Next's image optimiser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={album.coverUrl}
        alt=""
        loading={eager ? "eager" : "lazy"}
        className={`h-full w-full object-cover transition-[filter,transform] duration-500 ease-out group-hover:scale-[1.03] group-hover:brightness-110 ${logged || draft ? "brightness-[0.45]" : ""}`}
      />
      {logged && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-[rgba(13,12,10,0.90)] px-2.5 py-1 text-xs font-semibold text-accent-gold">
            <Check className="h-3.5 w-3.5" aria-hidden />
            In your log
          </span>
        </span>
      )}
      {draft && !logged && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="rounded-sm bg-[rgba(13,12,10,0.90)] px-2.5 py-1 text-xs font-semibold text-text-primary">In your drafts</span>
        </span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full bg-[rgba(13,12,10,0.90)] px-2.5 py-2 text-left transition-transform duration-300 ease-out group-hover:translate-y-0 group-focus-visible:translate-y-0">
        <span className="block truncate text-[13px] font-semibold leading-tight text-text-primary">{album.title}</span>
        <span className="block truncate text-xs leading-tight text-text-secondary">{album.artist}</span>
      </span>
    </>
  );
}
