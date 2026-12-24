"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData } from "@tanstack/react-query";
import { Search } from "lucide-react";
import type { WallAlbum } from "@/components/onboarding/types";
import { looksLikeArtist } from "@/lib/looks-like-artist";
import { trpc } from "@/lib/trpc";
import { useDebounced } from "@/lib/use-debounced";
import { cn } from "@/lib/utils";

interface Option {
  href: string;
  title: string;
  detail: string;
  image: string | null;
}

/**
 * The navbar's search box. Clicking into it shows a few covers, so there's something to go on
 * before typing; typing swaps them for the closest matches. Enter opens the full results.
 */
export function NavSearch() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(-1);
  const [ideas, setIdeas] = useState<WallAlbum[]>([]);

  const query = useDebounced(text.trim(), 350);
  const typing = text.trim() !== "";
  const { data, isError } = trpc.catalog.searchAll.useQuery(
    { query },
    { enabled: open && typing && query !== "", placeholderData: keepPreviousData, staleTime: 5 * 60_000, retry: false }
  );

  // The album list is only downloaded once someone opens the box, not on every page.
  useEffect(() => {
    if (!open || ideas.length > 0) return;
    let stale = false;
    import("@groovelog/validators/discover")
      .then(({ discoverAlbums, shuffled }) => {
        if (!stale) setIdeas(shuffled(discoverAlbums(null).slice(0, 120), 1 + Math.floor(Math.random() * 99_999)).slice(0, 8));
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [open, ideas.length]);

  const matches = typing && data ? toOptions(query, data) : [];
  const options: Option[] = typing
    ? matches
    : ideas.map((a) => ({ href: `/album/${a.spotifyId}`, title: a.title, detail: a.artist, image: a.coverUrl }));
  const all = typing ? `/search?q=${encodeURIComponent(text.trim())}` : "/search";

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function go(href: string) {
    close();
    inputRef.current?.blur();
    router.push(href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (options.length === 0) return;
      // -1 is the box itself, so going past either end comes back to it.
      const count = options.length + 1;
      setActive((i) => ((i + 1 + (e.key === "ArrowDown" ? 1 : -1) + count) % count) - 1);
    }
  }

  const optionProps = (i: number) => ({
    id: `nav-search-${i}`,
    role: "option" as const,
    "aria-selected": i === active,
    tabIndex: -1,
    onClick: close,
  });

  return (
    <form
      role="search"
      className="relative mr-2 hidden lg:block"
      onSubmit={(e) => {
        e.preventDefault();
        go(options[active]?.href ?? all);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <label htmlFor="nav-search" className="sr-only">
        Search albums, artists and songs
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary" aria-hidden />
      <input
        ref={inputRef}
        id="nav-search"
        type="text"
        inputMode="search"
        role="combobox"
        aria-expanded={open}
        aria-controls="nav-search-list"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `nav-search-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder="Search music"
        value={text}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="h-9 w-52 rounded-sm border border-border-default bg-bg-elevated pl-9 pr-3 text-sm text-text-primary transition-colors placeholder:text-text-secondary hover:border-border-strong focus:border-accent-gold focus:outline-none focus:ring-1 focus:ring-accent-gold xl:w-72"
      />

      {open && (
        // Keeps focus in the box, so a click lands before the panel closes.
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute right-0 top-full mt-2 w-[26rem] rounded-sm border border-border-strong bg-bg-base shadow-lg"
        >
          {typing ? (
            <>
              <div id="nav-search-list" role="listbox" aria-label="Matches">
                {options.map((o, i) => (
                  <Link
                    key={o.href}
                    href={o.href}
                    prefetch={false}
                    {...optionProps(i)}
                    className={cn("flex items-center gap-3 px-3 py-2 hover:bg-bg-elevated", i === active && "bg-bg-elevated")}
                  >
                    <span className="h-11 w-11 shrink-0 bg-bg-surface">
                      {o.image && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={o.image} alt="" className="h-full w-full object-cover" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-text-primary">{o.title}</span>
                      <span className="block truncate text-[13px] text-text-secondary">{o.detail}</span>
                    </span>
                  </Link>
                ))}
              </div>
              {options.length === 0 && (
                <p className="px-3 py-4 text-sm text-text-secondary" role="status">
                  {isError ? "Search isn’t working right now." : data && query === text.trim() ? "Nothing found." : "Searching…"}
                </p>
              )}
            </>
          ) : (
            <div className="p-3">
              <p className="mb-2.5 text-sm text-text-secondary">Heard any of these?</p>
              <div id="nav-search-list" role="listbox" aria-label="Album ideas" className="grid grid-cols-4 gap-1">
                {ideas.length === 0
                  ? Array.from({ length: 8 }, (_, i) => <span key={i} className="aspect-square bg-bg-surface" />)
                  : options.map((o, i) => (
                      <Link
                        key={o.href}
                        href={o.href}
                        prefetch={false}
                        title={`${o.title} by ${o.detail}`}
                        aria-label={`${o.title} by ${o.detail}`}
                        {...optionProps(i)}
                        className={cn("block aspect-square bg-bg-surface hover:brightness-110", i === active && "ring-2 ring-accent-gold")}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={o.image ?? ""} alt="" className="h-full w-full object-cover" />
                      </Link>
                    ))}
              </div>
            </div>
          )}
          <Link
            href={all}
            tabIndex={-1}
            onClick={close}
            className="block border-t border-border-default px-3 py-3 text-sm font-semibold text-text-primary underline-offset-4 hover:underline"
          >
            {typing ? "See all results" : "Browse all albums"}
          </Link>
        </div>
      )}
    </form>
  );
}

type Results = {
  albums: { album: { spotifyId: string; title: string; coverUrl: string | null }; artist: { spotifyId: string; name: string } }[];
  artists: { spotifyId: string; name: string; imageUrl: string | null }[];
  tracks: { spotifyId: string; title: string; artist: string; coverUrl: string | null }[];
};

function toOptions(query: string, { albums, artists, tracks }: Results): Option[] {
  const artist = artists.slice(0, 1).map((a) => ({ href: `/artist/${a.spotifyId}`, title: a.name, detail: "Artist", image: a.imageUrl }));
  const album = albums
    .slice(0, 4)
    .map((a) => ({ href: `/album/${a.album.spotifyId}`, title: a.album.title, detail: `Album by ${a.artist.name}`, image: a.album.coverUrl }));
  const song = tracks.slice(0, 2).map((t) => ({ href: `/track/${t.spotifyId}`, title: t.title, detail: `Song by ${t.artist}`, image: t.coverUrl }));
  return looksLikeArtist(query, albums, artists) ? [...artist, ...album, ...song] : [...album, ...artist, ...song];
}
