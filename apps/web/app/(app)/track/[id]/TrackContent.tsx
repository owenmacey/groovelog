"use client";

import Link from "next/link";
import { MemberScore } from "@/components/catalog/MemberScore";
import { BackButton } from "@/components/layout/BackButton";
import { SpotifyLink } from "@/components/catalog/SpotifyLink";
import { PageShell } from "@/components/layout/PageShell";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { trpc } from "@/lib/trpc";
import { usePageTitle } from "@/lib/use-page-title";
import { formatDurationMs, formatRating } from "@/lib/utils";
import { TrackRaters } from "./TrackRaters";
import { TrackSkeleton } from "./TrackSkeleton";

const primary =
  "inline-flex h-12 items-center rounded-sm bg-accent-gold px-6 text-base font-semibold text-text-inverse transition-colors hover:bg-accent-amber";
const secondary =
  "mt-3 inline-flex h-10 items-center rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong";

export function TrackContent({ spotifyId }: { spotifyId: string }) {
  const { data: me, isLoading: meLoading } = trpc.auth.me.useQuery();
  const { data, isLoading, error } = trpc.catalog.getTrack.useQuery({ spotifyId });
  usePageTitle(data && `${data.track.title} by ${data.artist.name}`);
  const albumSpotifyId = data?.album.spotifyId ?? "";
  const mine = trpc.entry.getMyAlbumEntry.useQuery({ albumSpotifyId }, { enabled: !!me && !!albumSpotifyId });

  if (isLoading) {
    return (
      <PageShell maxWidth="lg">
        <TrackSkeleton />
      </PageShell>
    );
  }

  if (error || !data) {
    return (
      <PageShell maxWidth="lg">
        <BackButton />
        <div className="py-20">
          <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">Couldn’t load this song.</h1>
          <p className="mt-3 text-text-secondary">The link may be wrong, or something went wrong on our side. Try again in a minute.</p>
        </div>
      </PageShell>
    );
  }

  const { track, album, artist, avgRating, ratingCount, userRating } = data;
  const year = album.releaseDate?.slice(0, 4) ?? null;
  const logged = mine.data?.status === "published" ? mine.data : null;
  // Songs are rated as part of logging their album.
  const logHref = `/album/${album.spotifyId}?log=1`;

  const action =
    meLoading || (me && mine.isLoading) ? (
      <div className="h-12" />
    ) : !me ? (
      <Link href={`/login?from=${encodeURIComponent(logHref)}`} className={primary}>
        Log in to rate this on the album
      </Link>
    ) : !logged ? (
      <Link href={logHref} className={primary}>
        {mine.data ? "Continue your draft" : "Rate this on the album"}
      </Link>
    ) : (
      <div>
        <p className="text-sm font-medium text-text-secondary">Your rating</p>
        {userRating !== null ? (
          <div className="mt-1.5 flex items-center gap-2.5 text-lg font-bold text-text-primary">
            <span aria-hidden="true">
              <HalfStarRating value={userRating} size="md" />
            </span>
            {formatRating(userRating)}
          </div>
        ) : (
          <p className="mt-1 text-text-primary">You logged the album but didn’t rate this one.</p>
        )}
        {userRating !== null ? (
          <Link href={`/entry/${logged.id}`} className={secondary}>
            See your entry
          </Link>
        ) : (
          <Link href={logHref} className={secondary}>
            Rate it
          </Link>
        )}
      </div>
    );

  return (
    <PageShell maxWidth="lg">
      <BackButton fallback={`/album/${album.spotifyId}`} />

      <article className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-x-5 pb-16 md:grid-cols-[17rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-14 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Link href={`/album/${album.spotifyId}`} className="block aspect-square bg-bg-elevated md:sticky md:top-20 md:row-span-2">
          {album.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={album.coverUrl} alt={`${album.title} cover`} className="h-full w-full object-cover" />
          )}
        </Link>

        <header className="min-w-0 self-end md:self-start">
          <p className="text-sm text-text-secondary">Song, {formatDurationMs(track.durationMs)}</p>
          <h1 className="mt-1 break-words font-display text-2xl font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-4xl lg:text-5xl">
            {track.title}
          </h1>
          <p className="mt-2 text-text-secondary md:text-lg">
            <Link href={`/artist/${artist.spotifyId}`} className="font-medium text-text-primary underline-offset-4 hover:underline">
              {artist.name}
            </Link>
            , from{" "}
            <Link href={`/album/${album.spotifyId}`} className="font-medium text-text-primary underline-offset-4 hover:underline">
              {album.title}
            </Link>
            {year && <> ({year})</>}
          </p>
          <SpotifyLink type="track" id={track.spotifyId} name={track.title} className="mt-2" />
        </header>

        <div className="col-span-2 mt-7 min-w-0 md:col-span-1 md:col-start-2">
          {avgRating !== null ? (
            <MemberScore avgRating={avgRating} ratingCount={ratingCount} />
          ) : (
            <p className="text-lg text-text-primary">No one has rated this song yet.</p>
          )}
          <div className="mt-7">{action}</div>

          {track.previewUrl && (
            <section className="mt-12">
              <h2 className="mb-4 font-display text-2xl font-bold tracking-[-0.02em]">Preview</h2>
              <audio controls src={track.previewUrl} className="h-10 w-full [color-scheme:dark]" />
            </section>
          )}

          {ratingCount > 0 && (
            <section className="mt-12">
              <h2 className="mb-4 font-display text-2xl font-bold tracking-[-0.02em]">Who rated it</h2>
              <TrackRaters spotifyId={spotifyId} />
            </section>
          )}
        </div>
      </article>
    </PageShell>
  );
}
