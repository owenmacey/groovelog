"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BackButton } from "@/components/layout/BackButton";
import { ListenLaterButton } from "@/components/catalog/ListenLaterButton";
import { MemberScore } from "@/components/catalog/MemberScore";
import { SpotifyLink } from "@/components/catalog/SpotifyLink";
import { PageShell } from "@/components/layout/PageShell";
import { RatingSpread } from "@/components/profile/RatingSpread";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { Button } from "@/components/ui/Button";
import { EntryEditor, type EntryData } from "@/components/entry/EntryEditor";
import { ShareCardButton } from "@/components/share/ShareCardDialog";
import { trpc } from "@/lib/trpc";
import { usePageTitle } from "@/lib/use-page-title";
import { formatRating } from "@/lib/utils";
import { AlbumEntries } from "./AlbumEntries";
import { AlbumSkeleton } from "./AlbumSkeleton";
import { AlbumTracklist } from "./AlbumTracklist";

/** With fewer ratings than this the breakdown just repeats the list of members. */
const MIN_FOR_SPREAD = 5;

const primary =
  "inline-flex h-12 items-center rounded-sm bg-accent-gold px-6 text-base font-semibold text-text-inverse transition-colors hover:bg-accent-amber";
const secondary =
  "inline-flex h-10 items-center rounded-sm border border-border-default bg-bg-elevated px-4 text-sm font-semibold text-text-primary transition-colors hover:border-border-strong";

export function AlbumContent({ spotifyId, autoLog = false }: { spotifyId: string; autoLog?: boolean }) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data: me, isLoading: meLoading } = trpc.auth.me.useQuery();
  const { data, isLoading, error } = trpc.catalog.getAlbum.useQuery({ spotifyId });
  usePageTitle(data && `${data.album.title} by ${data.artist.name}`);
  const mine = trpc.entry.getMyAlbumEntry.useQuery({ albumSpotifyId: spotifyId }, { enabled: !!me });

  // The log editor takes the place of the page's reviews and tracks while it's open.
  const [entry, setEntry] = useState<EntryData | null>(null);
  const [justPublished, setJustPublished] = useState(false);

  const openEditor = trpc.entry.getOrCreateDraft.useMutation({
    onSuccess: (data) => {
      setJustPublished(false);
      setEntry(data);
    },
    onError: (err) => toast.error(err.message),
  });

  function closeEditor() {
    setEntry(null);
    // A changed entry shows up on song, artist, profile and feed pages too, so nothing cached is safe to keep.
    void utils.invalidate();
    window.scrollTo({ top: 0 });
    // Drop ?log=1, or a refresh would open the editor again.
    if (autoLog) router.replace(`/album/${spotifyId}`);
  }

  // /album/<id>?log=1 opens the editor straight away, once.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (!autoLog || !me || autoOpened.current) return;
    autoOpened.current = true;
    openEditor.mutate({ albumSpotifyId: spotifyId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLog, me]);

  if (isLoading) {
    return (
      <PageShell maxWidth="lg">
        <AlbumSkeleton />
      </PageShell>
    );
  }

  if (error || !data) {
    return (
      <PageShell maxWidth="lg">
        <BackButton />
        <div className="py-20">
          <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">Couldn’t load this album.</h1>
          <p className="mt-3 text-text-secondary">The link may be wrong, or something went wrong on our side. Try again in a minute.</p>
        </div>
      </PageShell>
    );
  }

  const { album, artist, tracks, avgRating, ratingCount, entryCount, distribution } = data;
  const year = album.releaseDate?.slice(0, 4) ?? null;
  const spread = Array.from({ length: 10 }, (_, i) => distribution.find((d) => d.rating === i + 1)?.count ?? 0);
  const logged = mine.data?.status === "published" ? mine.data : null;

  // Nothing until we know whether they're logged in and have logged it, so the button never changes under them.
  const action =
    meLoading || (me && mine.isLoading) ? (
      <div className="h-12" />
    ) : !me ? (
      <Link href={`/login?from=${encodeURIComponent(`/album/${spotifyId}?log=1`)}`} className={primary}>
        Log in to log this album
      </Link>
    ) : logged ? (
      <div>
        {justPublished && (
          <p role="status" className="mb-4 font-display text-2xl font-bold tracking-[-0.02em]">
            It’s in your log.
          </p>
        )}
        <p className="text-sm font-medium text-text-secondary">{logged.overallRating !== null ? "Your rating" : "You’ve logged this"}</p>
        {logged.overallRating !== null && (
          <div className="mt-1.5 flex items-center gap-2.5 text-lg font-bold text-text-primary">
            <span aria-hidden="true">
              <HalfStarRating value={logged.overallRating} size="md" />
            </span>
            {formatRating(logged.overallRating)}
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {justPublished && (
            <ShareCardButton
              entryId={logged.id}
              albumTitle={album.title}
              className="inline-flex h-10 items-center gap-2 rounded-sm bg-accent-gold px-4 text-sm font-semibold text-text-inverse transition-colors hover:bg-accent-amber"
            >
              Share this rating
            </ShareCardButton>
          )}
          <Link href={`/entry/${logged.id}`} className={secondary}>
            See your entry
          </Link>
          <Button
            variant="ghost"
            className="h-10 rounded-sm font-semibold"
            loading={openEditor.isPending}
            onClick={() => openEditor.mutate({ albumSpotifyId: spotifyId })}
          >
            Edit
          </Button>
        </div>
      </div>
    ) : (
      <div className="flex flex-wrap gap-2.5">
        <Button
          className="h-12 rounded-sm px-6 text-base font-semibold"
          loading={openEditor.isPending}
          onClick={() => openEditor.mutate({ albumSpotifyId: spotifyId })}
        >
          {mine.data ? "Continue your draft" : "Log this album"}
        </Button>
        <ListenLaterButton
          albumSpotifyId={spotifyId}
          albumTitle={album.title}
          className="inline-flex h-12 items-center gap-2 rounded-sm border border-border-default bg-bg-elevated px-5 text-base font-semibold text-text-primary transition-colors hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
        />
      </div>
    );

  return (
    <PageShell maxWidth="lg">
      <BackButton fallback={`/artist/${artist.spotifyId}`} />

      <article className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-x-5 pb-16 md:grid-cols-[17rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-14 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="aspect-square bg-bg-elevated md:sticky md:top-20 md:row-span-2">
          {album.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={album.coverUrl} alt={`${album.title} cover`} className="h-full w-full object-cover" />
          )}
        </div>

        <header className="min-w-0 self-end md:self-start">
          <h1 className="break-words font-display text-2xl font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-4xl lg:text-5xl">
            {album.title}
          </h1>
          <p className="mt-2 text-text-secondary md:text-lg">
            <Link href={`/artist/${artist.spotifyId}`} className="font-medium text-text-primary underline-offset-4 hover:underline">
              {artist.name}
            </Link>
            {year && <>, {year}</>}
            {album.albumType !== "album" && <span className="capitalize">, {album.albumType}</span>}
          </p>
          <SpotifyLink type="album" id={spotifyId} name={album.title} className="mt-2" />
        </header>

        <div className="col-span-2 min-w-0 md:col-span-1 md:col-start-2">
          {entry ? (
            <EntryEditor
              entry={entry}
              albumTracks={tracks.map(({ track }) => track)}
              onClose={closeEditor}
              onPublished={() => {
                setJustPublished(true);
                closeEditor();
              }}
            />
          ) : (
            <>
              {ratingCount > 0 && avgRating !== null ? (
                <div className="mt-7">
                  <MemberScore avgRating={avgRating} ratingCount={ratingCount} />
                </div>
              ) : (
                entryCount === 0 && <p className="mt-6 text-lg text-text-primary">No one has logged this yet. Be the first.</p>
              )}

              <div className="mt-7">{action}</div>

              {entryCount > 0 && (
                <section className="mt-12">
                  <h2 className="mb-4 font-display text-2xl font-bold tracking-[-0.02em]">Ratings and reviews</h2>
                  <AlbumEntries spotifyId={spotifyId} />
                </section>
              )}

              {ratingCount >= MIN_FOR_SPREAD && (
                <div className="mt-12 max-w-lg">
                  <RatingSpread spread={spread} min={MIN_FOR_SPREAD} unit="member" heading="How members rated it" />
                </div>
              )}

              {tracks.length > 0 && (
                <section className="mt-12">
                  <h2 className="mb-2 font-display text-2xl font-bold tracking-[-0.02em]">Tracks</h2>
                  <AlbumTracklist tracks={tracks} />
                </section>
              )}
            </>
          )}
        </div>
      </article>
    </PageShell>
  );
}
