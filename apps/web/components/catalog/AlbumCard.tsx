import Link from "next/link";
import { cn, formatCount, formatRating } from "@/lib/utils";
import type { Album, Artist } from "@groovelog/db";

interface AlbumCardProps {
  album: Pick<Album, "spotifyId" | "title" | "coverUrl" | "releaseDate">;
  /** Leave out on the artist's own page. */
  artist?: Pick<Artist, "name">;
  avgRating: number | null;
  ratingCount: number;
  userRating: number | null;
  className?: string;
}

/** A cover with its title and, once members have rated it, their average. */
export function AlbumCard({ album, artist, avgRating, ratingCount, userRating, className }: AlbumCardProps) {
  const year = album.releaseDate?.slice(0, 4);

  return (
    <Link href={`/album/${album.spotifyId}`} className={cn("group block min-w-0", className)}>
      <div className="aspect-square bg-bg-elevated">
        {album.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={album.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </div>
      <p className="mt-2.5 line-clamp-2 break-words text-[15px] font-semibold leading-snug text-text-primary underline-offset-4 group-hover:underline">
        {album.title}
      </p>
      <p className="mt-0.5 truncate text-sm text-text-secondary">{[artist?.name, year].filter(Boolean).join(", ")}</p>
      {avgRating !== null && (
        <p className="mt-1 text-sm text-text-secondary">
          <span className="text-[15px] font-semibold text-accent-gold">{formatRating(avgRating)}</span> from {formatCount(ratingCount)}{" "}
          {ratingCount === 1 ? "member" : "members"}
        </p>
      )}
      {userRating !== null && <p className="text-sm text-text-secondary">You gave it {formatRating(userRating)}</p>}
    </Link>
  );
}
