import Link from "next/link";
import { Shuffle } from "lucide-react";
import { ArtistTile } from "@/components/catalog/ArtistTile";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { GENRES, WELL_KNOWN_ARTISTS, discoverAlbums, shuffled } from "@groovelog/validators/discover";
import type { WallAlbum } from "@/components/onboarding/types";
import { AlbumWall, WallSkeleton } from "./AlbumWall";
import { FilterButton, FilterRow } from "./FilterRow";

const FOR_YOU = "for-you";
const LOGGED = "logged";
const WELL_KNOWN = "well-known";

/** Divides by 3 and 8, so rows are full on phones and wide screens. */
const PAGE = 72;
/** With fewer than this, a wall looks broken rather than short. */
const MIN_WALL = 12;

/** The wall of covers, and what it's showing: made for you, by genre, or what members have logged. */
export function Browse({ params, set }: { params: URLSearchParams; set: (changes: Record<string, string | null>) => void }) {
  const { data: me, isLoading: meLoading } = trpc.auth.me.useQuery();
  const mine = trpc.onboarding.getMyWall.useQuery(undefined, { enabled: !!me, staleTime: 5 * 60_000, retry: 1 });
  const recent = trpc.catalog.getRecentlyLogged.useQuery();
  const loggedQuery = trpc.entry.listMyAlbumIds.useQuery(undefined, { enabled: !!me });

  const forYou = mine.data?.albums ?? [];
  const recentlyLogged = recent.data ?? [];
  const hasForYou = !!me && (mine.isLoading || forYou.length >= MIN_WALL);
  const hasLogged = recentlyLogged.length >= MIN_WALL;

  const asked = params.get("from");
  const from =
    asked === WELL_KNOWN || (asked && GENRES.includes(asked)) || (asked === LOGGED && (hasLogged || recent.isLoading))
      ? asked
      : hasForYou
        ? FOR_YOU
        : WELL_KNOWN;
  const seed = Number(params.get("mix")) || 0;
  const shown = Math.max(PAGE, Number(params.get("show")) || 0);

  const loading = (!asked && meLoading) || (from === FOR_YOU && mine.isLoading) || (from === LOGGED && recent.isLoading);
  const pool: WallAlbum[] =
    from === FOR_YOU ? forYou : from === LOGGED ? recentlyLogged : discoverAlbums(from === WELL_KNOWN ? null : from);
  const albums = shuffled(pool, seed).slice(0, shown);

  const choose = (next: string) => set({ from: next, mix: null, show: null });
  const note =
    from === FOR_YOU
      ? "Albums you haven’t logged, based on your ratings and picks."
      : from === LOGGED
        ? "What members have logged lately."
        : from === WELL_KNOWN
          ? "Well-known albums from every genre. Pick one you’ve heard."
          : `Well-known ${from === "R&B" || from === "Latin" ? from : from.toLowerCase()} albums. Pick one you’ve heard.`;

  return (
    <>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <FilterRow label="Which albums to show">
          {hasForYou && (
            <FilterButton selected={from === FOR_YOU} onClick={() => choose(FOR_YOU)}>
              For you
            </FilterButton>
          )}
          <FilterButton selected={from === WELL_KNOWN} onClick={() => choose(WELL_KNOWN)}>
            A bit of everything
          </FilterButton>
          {hasLogged && (
            <FilterButton selected={from === LOGGED} onClick={() => choose(LOGGED)}>
              Logged by members
            </FilterButton>
          )}
          {GENRES.map((g) => (
            <FilterButton key={g} selected={from === g} onClick={() => choose(g)}>
              {g}
            </FilterButton>
          ))}
        </FilterRow>

        <div className="flex items-center justify-between gap-6 py-4">
          <p className="text-sm text-text-secondary" aria-live="polite">
            {loading ? "Putting your wall together. The first time can take a few seconds." : note}
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => set({ mix: String(1 + Math.floor(Math.random() * 99_999)) })}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-sm text-sm font-semibold text-text-primary underline-offset-4 hover:underline disabled:opacity-50"
          >
            <Shuffle className="h-4 w-4" aria-hidden />
            Shuffle
          </button>
        </div>

        {me && mine.isSuccess && !hasForYou && (
          <p className="pb-4 text-sm text-text-secondary">
            <Link
              href="/welcome?restart"
              className="font-semibold text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary"
            >
              Pick artists you like
            </Link>{" "}
            and this page will suggest albums for you.
          </p>
        )}
      </div>

      {loading ? (
        <WallSkeleton />
      ) : (
        // Keyed so a new choice sweeps in instead of covers swapping in place.
        <AlbumWall key={`${from}-${seed}`} albums={albums} loggedIds={new Set(loggedQuery.data)} />
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {!loading && (pool.length > albums.length || from === FOR_YOU) && (
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            {pool.length > albums.length && (
              <Button variant="secondary" className="h-10 rounded-sm font-semibold" onClick={() => set({ show: String(shown + PAGE) })}>
                Show more
              </Button>
            )}
            {from === FOR_YOU && (
              <Link
                href="/welcome?restart"
                className="text-sm font-medium text-text-primary underline decoration-border-strong underline-offset-4 hover:decoration-text-primary"
              >
                Change the artists and genres you picked
              </Link>
            )}
          </div>
        )}

        <section className="mt-16">
          <h2 className="mb-5 font-display text-2xl font-bold tracking-[-0.02em]">Or start with an artist</h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-6 lg:grid-cols-8 lg:gap-x-4">
            {WELL_KNOWN_ARTISTS.slice(0, 24).map((a) => (
              <li key={a.spotifyId} className="min-w-0">
                <ArtistTile artist={a} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
