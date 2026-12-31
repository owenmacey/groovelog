import { isSpotifyId } from "@/lib/spotify-id";
import { cn } from "@/lib/utils";

/**
 * Where an album, song or artist's details and artwork came from. Spotify's rules ask for this beside them: a link
 * back, their icon (unaltered, white on dark, at least 21px) and one of their approved wordings, of which this is one.
 */
export function SpotifyLink({ type, id, name, className }: { type: "album" | "track" | "artist"; id: string; name: string; className?: string }) {
  if (!isSpotifyId(id)) return null;
  return (
    <a
      href={`https://open.spotify.com/${type}/${encodeURIComponent(id)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Listen to ${name} on Spotify, opens in a new tab`}
      className={cn(
        "inline-flex h-11 w-fit items-center gap-3 rounded-sm text-sm font-semibold text-text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/spotify-icon-white.svg" alt="" width={24} height={23} />
      Listen on Spotify
    </a>
  );
}
