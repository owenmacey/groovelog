"use client";

import { AlbumCard } from "@/components/catalog/AlbumCard";
import { BackButton } from "@/components/layout/BackButton";
import { SpotifyLink } from "@/components/catalog/SpotifyLink";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { usePageTitle } from "@/lib/use-page-title";
import { formatCount } from "@/lib/utils";
import { ArtistSkeleton, CoverGridSkeleton } from "./ArtistSkeleton";

export function ArtistContent({ spotifyId }: { spotifyId: string }) {
  const { data, isLoading, error } = trpc.catalog.getArtist.useQuery({ spotifyId });
  usePageTitle(data?.artist.name);

  if (isLoading) {
    return (
      <PageShell maxWidth="lg">
        <ArtistSkeleton />
      </PageShell>
    );
  }

  if (error || !data) {
    return (
      <PageShell maxWidth="lg">
        <BackButton />
        <div className="py-20">
          <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">Couldn’t load this artist.</h1>
          <p className="mt-3 text-text-secondary">The link may be wrong, or something went wrong on our side. Try again in a minute.</p>
        </div>
      </PageShell>
    );
  }

  const { artist, followerCount } = data;

  return (
    <PageShell maxWidth="lg">
      <BackButton />
      <header className="flex items-end gap-5 md:gap-10">
        {artist.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={artist.imageUrl} alt="" className="aspect-square w-32 shrink-0 bg-bg-elevated object-cover sm:w-52 lg:w-64" />
        )}
        <div className="min-w-0">
          <h1 className="break-words font-display text-3xl font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-5xl lg:text-6xl">
            {artist.name}
          </h1>
          {artist.genres.length > 0 && (
            <p className="mt-3 text-text-secondary first-letter:uppercase md:text-lg">{artist.genres.slice(0, 3).join(", ")}</p>
          )}
          {!!followerCount && <p className="mt-1 text-sm text-text-secondary">{formatCount(followerCount)} followers on Spotify</p>}
          <SpotifyLink type="artist" id={spotifyId} name={artist.name} className="mt-2" />
        </div>
      </header>

      <div className="space-y-16 pb-16 pt-14">
        <Releases spotifyId={spotifyId} kind="album" heading="Albums" />
        <Releases spotifyId={spotifyId} kind="single" heading="Singles and EPs" />
      </div>
    </PageShell>
  );
}

function Releases({ spotifyId, kind, heading }: { spotifyId: string; kind: "album" | "single"; heading: string }) {
  const query = trpc.catalog.getArtistAlbums.useInfiniteQuery(
    { spotifyId, kind },
    { getNextPageParam: (page) => page.nextCursor }
  );
  const releases = query.data?.pages.flatMap((p) => p.albums) ?? [];

  if (query.isSuccess && releases.length === 0) return null;

  return (
    <section>
      <h2 className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">{heading}</h2>
      {query.isLoading ? (
        <CoverGridSkeleton />
      ) : releases.length === 0 ? (
        <p className="text-text-secondary">Couldn’t load these. Try again in a minute.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
          {releases.map(({ album, ...rating }) => (
            <li key={album.id} className="min-w-0">
              <AlbumCard album={album} {...rating} />
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage && (
        <Button
          variant="secondary"
          className="mt-8 h-10 rounded-sm font-semibold"
          loading={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          Show more
        </Button>
      )}
    </section>
  );
}
