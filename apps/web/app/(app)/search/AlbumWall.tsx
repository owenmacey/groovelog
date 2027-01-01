import Link from "next/link";
import { ListenLaterOnCover } from "@/components/catalog/ListenLaterButton";
import { WallCover, wallCoverClass } from "@/components/catalog/WallCover";
import type { WallAlbum } from "@/components/onboarding/types";

const grid = "grid grid-cols-3 gap-px bg-bg-base sm:grid-cols-5 lg:grid-cols-8";

/** Edge-to-edge covers, like the wall in onboarding. Each one opens its album. */
export function AlbumWall({ albums, loggedIds }: { albums: WallAlbum[]; loggedIds: Set<string> }) {
  return (
    <ul className={grid}>
      {albums.map((a, i) => {
        const logged = loggedIds.has(a.spotifyId);
        return (
          <li
            key={a.spotifyId}
            className="wall-cover group/tile relative"
            // The sweep only covers the first screen; anything further down is simply there.
            style={{ animationDelay: `${Math.min((i % 8) + Math.floor(i / 8), 12) * 30}ms` }}
          >
            <Link
              href={`/album/${a.spotifyId}`}
              prefetch={false}
              aria-label={`${a.title} by ${a.artist}${logged ? ", in your log" : ""}`}
              className={wallCoverClass}
            >
              <WallCover album={a} logged={logged} eager={i < 24} />
            </Link>
            <ListenLaterOnCover albumSpotifyId={a.spotifyId} albumTitle={a.title} />
          </li>
        );
      })}
    </ul>
  );
}

export function WallSkeleton() {
  return (
    <div className={grid}>
      {Array.from({ length: 32 }, (_, i) => (
        <div key={i} className="aspect-square animate-pulse bg-bg-surface" style={{ animationDelay: `${(i % 8) * 80}ms` }} />
      ))}
    </div>
  );
}
