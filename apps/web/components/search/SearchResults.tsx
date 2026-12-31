"use client";

import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import { AlbumCard } from "@/components/catalog/AlbumCard";
import { ArtistTile } from "@/components/catalog/ArtistTile";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { looksLikeArtist } from "@/lib/looks-like-artist";
import { cn } from "@/lib/utils";
import { PersonRow } from "./PersonRow";

export const SEARCH_TYPES = [
  { value: "all", label: "All" },
  { value: "album", label: "Albums" },
  { value: "artist", label: "Artists" },
  { value: "track", label: "Songs" },
  { value: "people", label: "People" },
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number]["value"];

export function SearchResults({ query, type, onType }: { query: string; type: SearchType; onType: (type: SearchType) => void }) {
  if (type === "all") return <Everything query={query} onType={onType} />;
  if (type === "people") return <PeopleResults query={query} />;
  return <CatalogResults query={query} type={type} />;
}

const albumGrid = "grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-5";
const artistGrid = "grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-6 lg:gap-x-4";

// ─── Everything at once ───────────────────────────────────────────────────────

function Everything({ query, onType }: { query: string; onType: (type: SearchType) => void }) {
  const { data, isLoading, isError, isPlaceholderData } = trpc.catalog.searchAll.useQuery(
    { query },
    // The last results stay up, dimmed, until the next ones arrive: no flash on every letter.
    { placeholderData: keepPreviousData, staleTime: 5 * 60_000, retry: false }
  );
  const people = trpc.user.search.useQuery({ query }, { placeholderData: keepPreviousData });

  if (isLoading) return <Loading />;
  const members = people.data?.users.slice(0, 3) ?? [];
  if (isError && members.length === 0) return <Message title="Search isn’t working right now." body="Try again in a minute." />;

  const { albums = [], artists = [], tracks = [] } = data ?? {};
  if (albums.length + artists.length + tracks.length + members.length === 0) return <Nothing query={query} limited={data?.limited} />;

  const artistFirst = looksLikeArtist(query, albums, artists);
  const exactMember = members.some((m) => m.username.toLowerCase() === query.toLowerCase().replace(/^@/, ""));

  const albumSection = albums.length > 0 && (
    <Section key="albums" title="Albums" onMore={() => onType("album")} more="More albums">
      <ul className={albumGrid}>
        {albums.map((a) => (
          <li key={a.album.spotifyId} className="min-w-0">
            <AlbumCard {...a} />
          </li>
        ))}
      </ul>
    </Section>
  );
  const artistSection = artists.length > 0 && (
    <Section key="artists" title="Artists" onMore={() => onType("artist")} more="More artists">
      <ul className={artistGrid}>
        {artists.slice(0, 6).map((a, i) => (
          <li key={a.spotifyId} className={cn("min-w-0", i >= 3 && "hidden sm:block", i >= 4 && "sm:hidden lg:block")}>
            <ArtistTile artist={a} />
          </li>
        ))}
      </ul>
    </Section>
  );

  return (
    <div aria-busy={isPlaceholderData} className={cn("space-y-14 transition-opacity", isPlaceholderData && "opacity-50")}>
      {data?.limited && <Limited />}
      {exactMember && <PeopleSection members={members} onMore={() => onType("people")} />}
      {artistFirst ? [artistSection, albumSection] : [albumSection, artistSection]}
      {tracks.length > 0 && (
        <Section title="Songs" onMore={() => onType("track")} more="More songs">
          <ul className="divide-y divide-border-default border-y border-border-default lg:columns-2 lg:gap-x-10 lg:divide-y-0 lg:border-y-0">
            {tracks.slice(0, 6).map((t) => (
              <SongRow key={t.spotifyId} song={t} />
            ))}
          </ul>
        </Section>
      )}
      {members.length > 0 && !exactMember && <PeopleSection members={members} onMore={() => onType("people")} />}
    </div>
  );
}

function PeopleSection({ members, onMore }: { members: React.ComponentProps<typeof PersonRow>["person"][]; onMore: () => void }) {
  return (
    <Section title="People" onMore={onMore} more="More people">
      <ul className="max-w-3xl divide-y divide-border-default border-y border-border-default">
        {members.map((m) => (
          <PersonRow key={m.id} person={m} />
        ))}
      </ul>
    </Section>
  );
}

function Section({ title, more, onMore, children }: { title: string; more: string; onMore: () => void; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">{title}</h2>
        <button
          type="button"
          onClick={() => {
            onMore();
            window.scrollTo({ top: 0 });
          }}
          className="text-sm font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary"
        >
          {more}
        </button>
      </div>
      {children}
    </section>
  );
}

function SongRow({ song }: { song: { spotifyId: string; title: string; artist: string; albumTitle: string; coverUrl: string | null } }) {
  return (
    <li className="break-inside-avoid lg:border-b lg:border-border-default">
      <Link href={`/track/${song.spotifyId}`} prefetch={false} className="group flex items-center gap-3.5 py-2.5">
        <span className="h-12 w-12 shrink-0 bg-bg-elevated">
          {song.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={song.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold leading-snug text-text-primary underline-offset-4 group-hover:underline">
            {song.title}
          </span>
          <span className="block truncate text-sm text-text-secondary">
            {song.artist}, from {song.albumTitle}
          </span>
        </span>
      </Link>
    </li>
  );
}

// ─── One kind at a time ───────────────────────────────────────────────────────

function CatalogResults({ query, type }: { query: string; type: "album" | "artist" | "track" }) {
  const search = trpc.catalog.search.useInfiniteQuery(
    { query, type },
    { getNextPageParam: (page) => page.nextCursor, placeholderData: keepPreviousData, retry: false }
  );
  if (search.isLoading) return <Loading />;
  if (search.isError && !search.data) return <Message title="Search isn’t working right now." body="Try again in a minute." />;

  const pages = search.data?.pages ?? [];
  // Spotify sometimes repeats a result on the next page.
  const once = <T,>(items: T[], id: (item: T) => string) => Array.from(new Map(items.map((i) => [id(i), i])).values());
  const albums = once(pages.flatMap((p) => p.albums), (a) => a.album.spotifyId);
  const artists = once(pages.flatMap((p) => p.artists), (a) => a.spotifyId);
  const tracks = once(pages.flatMap((p) => p.tracks), (t) => t.spotifyId);
  const limited = pages.some((p) => p.limited);
  if (albums.length + artists.length + tracks.length === 0) return <Nothing query={query} limited={limited} />;

  return (
    <div aria-busy={search.isPlaceholderData} className={cn("transition-opacity", search.isPlaceholderData && "opacity-50")}>
      {limited && <Limited className="mb-6" />}
      {type === "album" && (
        <ul className={albumGrid}>
          {albums.map((a) => (
            <li key={a.album.spotifyId} className="min-w-0">
              <AlbumCard {...a} />
            </li>
          ))}
        </ul>
      )}
      {type === "artist" && (
        <ul className={artistGrid}>
          {artists.map((a) => (
            <li key={a.spotifyId} className="min-w-0">
              <ArtistTile artist={a} />
            </li>
          ))}
        </ul>
      )}
      {type === "track" && (
        <ul className="max-w-3xl divide-y divide-border-default border-y border-border-default">
          {tracks.map((t) => (
            <SongRow key={t.spotifyId} song={t} />
          ))}
        </ul>
      )}
      <More show={search.hasNextPage} loading={search.isFetchingNextPage} onClick={() => void search.fetchNextPage()} />
    </div>
  );
}

function PeopleResults({ query }: { query: string }) {
  const search = trpc.user.search.useInfiniteQuery(
    { query },
    { getNextPageParam: (page) => page.nextCursor, placeholderData: keepPreviousData }
  );
  if (search.isLoading) return <Loading />;
  const people = search.data?.pages.flatMap((p) => p.users) ?? [];
  if (people.length === 0) return <Message title={`No members called “${query}”.`} body="Check the spelling, or try part of their name." />;

  return (
    <>
      <ul className="max-w-3xl divide-y divide-border-default border-y border-border-default">
        {people.map((p) => (
          <PersonRow key={p.id} person={p} />
        ))}
      </ul>
      <More show={search.hasNextPage} loading={search.isFetchingNextPage} onClick={() => void search.fetchNextPage()} />
    </>
  );
}

// ─── Shared ───────────────────────────────────────────────────────────────────

function More({ show, loading, onClick }: { show: boolean; loading: boolean; onClick: () => void }) {
  if (!show) return null;
  return (
    <Button variant="secondary" className="mt-8 h-10 rounded-sm font-semibold" loading={loading} onClick={onClick}>
      Show more
    </Button>
  );
}

function Loading() {
  return (
    <div role="status" aria-label="Searching" className={albumGrid}>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i}>
          <div className="skeleton aspect-square rounded-none" />
          <div className="skeleton mt-3 h-4 w-3/4 rounded-sm" />
        </div>
      ))}
    </div>
  );
}

const SOURCE = process.env.NEXT_PUBLIC_MUSIC_SOURCE === "musicbrainz" ? "MusicBrainz" : "Spotify";

/** The source can't be asked right now, so only albums we already know about were searched. */
const Limited = ({ className }: { className?: string }) => (
  <p className={cn("text-sm text-text-secondary", className)} role="status">
    {SOURCE} isn’t answering right now, so these results may be missing some music.
  </p>
);

const Nothing = ({ query, limited = false }: { query: string; limited?: boolean | undefined }) => (
  <Message
    title={`Nothing found for “${query}”.`}
    body={
      limited
        ? `${SOURCE} isn’t answering right now, so only some albums can be found. Try again later, or clear the search to pick from the covers.`
        : "Check the spelling, or clear the search to pick from the covers."
    }
  />
);

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="py-10">
      <p className="break-words font-display text-2xl font-bold tracking-[-0.02em]">{title}</p>
      <p className="mt-2 text-text-secondary">{body}</p>
    </div>
  );
}
