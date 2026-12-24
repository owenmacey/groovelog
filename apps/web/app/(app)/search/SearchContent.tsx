"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { SearchResults, SEARCH_TYPES, type SearchType } from "@/components/search/SearchResults";
import { useDebounced } from "@/lib/use-debounced";
import { Browse } from "./Browse";
import { FilterButton, FilterRow } from "./FilterRow";
import { People } from "./People";

/**
 * One page for finding things. With nothing typed it's a wall of covers to pick from, because an
 * empty search box makes people go blank; typing swaps the wall for results. Everything chosen here
 * lives in the URL, so going back from an album finds the page as it was left.
 */
export function SearchContent() {
  const params = useSearchParams();
  const pathname = usePathname();
  const inputRef = useRef<HTMLInputElement>(null);

  const query = params.get("q") ?? "";
  const type = (SEARCH_TYPES.find((t) => t.value === params.get("type"))?.value ?? "all") as SearchType;

  /** Changes the URL without adding a step to the browser's history. */
  function set(changes: Record<string, string | null>) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    window.history.replaceState(null, "", next.size > 0 ? `${pathname}?${next}` : pathname);
  }

  const [text, setText] = useState(query);
  const settled = useDebounced(text.trim(), 350);
  const sent = useRef(query);

  useEffect(() => {
    if (settled === sent.current) return;
    sent.current = settled;
    // Clearing the box goes back to a fresh start, but someone looking for people still is.
    set({ q: settled, ...(settled === "" && type !== "people" ? { type: null } : {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  // The URL can also change from outside, e.g. the navbar's People and Browse links.
  useEffect(() => {
    if (query === sent.current) return;
    sent.current = query;
    setText(query);
  }, [query]);

  // Empty the moment the box is cleared; otherwise wait for the pause in typing.
  const searching = text.trim() !== "" && query !== "";

  return (
    <main className="pb-24">
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-12">
        <h1 className="font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
          {type === "people" ? "Find people" : "What have you listened to?"}
        </h1>
      </div>

      <div className="sticky top-14 z-30 bg-bg-base">
        <form
          role="search"
          className="mx-auto max-w-7xl px-4 py-4 sm:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            // Puts the phone keyboard away so the results can be seen.
            inputRef.current?.blur();
          }}
        >
          <label htmlFor="page-search" className="sr-only">
            Search albums, artists, songs and people
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-secondary" aria-hidden />
            <input
              ref={inputRef}
              id="page-search"
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setText("");
              }}
              placeholder={type === "people" ? "Search by name or username" : "Search for any album, artist or song"}
              className="h-14 w-full rounded-sm border border-border-default bg-bg-elevated pl-12 pr-12 text-base text-text-primary transition-colors placeholder:text-text-secondary hover:border-border-strong focus:border-border-accent focus:outline-none focus:ring-2 focus:ring-accent-gold sm:text-lg"
            />
            {text && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setText("");
                  inputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-sm text-text-secondary transition-colors hover:text-text-primary"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
        </form>
      </div>

      {searching ? (
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <FilterRow label="Show">
            {SEARCH_TYPES.map((t) => (
              <FilterButton key={t.value} selected={t.value === type} onClick={() => set({ type: t.value === "all" ? null : t.value })}>
                {t.label}
              </FilterButton>
            ))}
          </FilterRow>
          <div className="mt-6">
            <SearchResults query={query} type={type} onType={(t) => set({ type: t })} />
          </div>
        </div>
      ) : type === "people" ? (
        <People />
      ) : (
        <Browse params={params} set={set} />
      )}
    </main>
  );
}
