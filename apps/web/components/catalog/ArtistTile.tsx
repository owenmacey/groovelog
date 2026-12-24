import Link from "next/link";

/** An artist's photo and name, linking to their page. */
export function ArtistTile({ artist }: { artist: { spotifyId: string; name: string; imageUrl: string | null } }) {
  return (
    <Link href={`/artist/${artist.spotifyId}`} prefetch={false} className="group block">
      <div className="aspect-square bg-bg-elevated">
        {artist.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artist.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </div>
      <p className="mt-2 truncate text-sm font-semibold text-text-primary underline-offset-4 group-hover:underline">{artist.name}</p>
    </Link>
  );
}
