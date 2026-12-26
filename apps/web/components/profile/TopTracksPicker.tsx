"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { TOP_TRACKS_MAX } from "@groovelog/validators";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";
import { useDialog } from "@/lib/use-dialog";
import { cn, formatRating } from "@/lib/utils";

/** Rows drawn at once. Someone with thousands of rated songs searches for the rest. */
const SHOWN = 100;
const SEARCH_FROM = 12;

/** Choosing the five songs on your profile. Tap to add, tap again to take out; the order you tap is the order they show. */
export function TopTracksPicker({ onClose }: { onClose: () => void }) {
  const panelRef = useDialog(onClose);
  const utils = trpc.useUtils();
  // Always asked for fresh: picks saved a moment ago have to be the ones ticked.
  const choices = trpc.entry.getTopTrackChoices.useQuery(undefined, { gcTime: 0, refetchOnWindowFocus: false });
  const songs = choices.data ?? [];
  const saved = songs.filter((t) => t.pick !== null).map((t) => t.id);

  const [changed, setChanged] = useState<string[] | null>(null);
  const [search, setSearch] = useState("");
  const picks = changed ?? saved;
  const full = picks.length >= TOP_TRACKS_MAX;

  const words = search.trim().toLowerCase();
  const matches = words ? songs.filter((t) => `${t.title} ${t.artistName} ${t.albumTitle}`.toLowerCase().includes(words)) : songs;

  const save = trpc.entry.setTopTracks.useMutation({
    onSuccess: async () => {
      await Promise.all([utils.entry.getTopRated.invalidate(), utils.entry.getEntry.invalidate()]);
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });

  const toggle = (id: string) => setChanged(picks.includes(id) ? picks.filter((p) => p !== id) : [...picks, id]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Pick your top five">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="sheet-backdrop absolute inset-0 cursor-default bg-[rgba(13,12,10,0.8)]" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-panel relative flex h-[85dvh] w-full flex-col border border-border-default bg-bg-surface focus:outline-none sm:h-[80dvh] sm:max-w-[30rem]"
      >
        <div className="shrink-0 border-b border-border-default pb-4 pl-5 pr-3 pt-3">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-text-primary">Pick your top five</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <p className="pr-2 text-sm text-text-secondary">They show in the order you tap them. Your highest-rated songs fill any empty spots.</p>
          {songs.length > SEARCH_FROM && (
            <div className="mt-3 pr-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search the songs you’ve rated"
                placeholder="Search the songs you’ve rated"
                className="h-11 w-full rounded-sm border border-border-default bg-bg-elevated px-3 text-[16px] text-text-primary sm:text-[15px] placeholder:text-text-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
              />
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {choices.isLoading ? (
            <div role="status" aria-label="Loading your songs" className="skeleton m-5 h-60 rounded-sm" />
          ) : choices.isError ? (
            <p className="p-5 text-text-secondary">Your songs didn’t load. Try again in a minute.</p>
          ) : matches.length === 0 ? (
            <p className="p-5 text-text-secondary">None of the songs you’ve rated match that.</p>
          ) : (
            <ul className="divide-y divide-border-default">
              {matches.slice(0, SHOWN).map((t) => {
                const place = picks.indexOf(t.id);
                const on = place !== -1;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={!on && full}
                      onClick={() => toggle(t.id)}
                      className="flex w-full items-center gap-3.5 px-5 py-2.5 text-left transition-colors enabled:hover:bg-bg-elevated disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-gold"
                    >
                      <span className="h-11 w-11 shrink-0 bg-bg-elevated">
                        {t.coverUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={t.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[15px] font-medium leading-snug", on ? "text-accent-sage" : "text-text-primary")}>{t.title}</span>
                        <span className="block truncate text-sm leading-snug text-text-secondary">{t.artistName}</span>
                      </span>
                      <span className="text-[15px] text-text-secondary">{formatRating(t.rating)}</span>
                      <span
                        aria-hidden
                        className={cn(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border text-sm font-semibold",
                          on ? "border-accent-sage bg-accent-sage text-text-inverse" : "border-border-strong"
                        )}
                      >
                        {on && place + 1}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {matches.length > SHOWN && <p className="px-5 py-4 text-sm text-text-secondary">Search to find the rest of your songs.</p>}
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-border-default px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="flex-1 text-sm text-text-secondary" aria-live="polite">
            {picks.length} of {TOP_TRACKS_MAX} picked
          </p>
          {picks.length > 0 && (
            <Button variant="ghost" className="h-11 rounded-sm" disabled={save.isPending} onClick={() => setChanged([])}>
              Clear
            </Button>
          )}
          <Button className="h-11 rounded-sm px-6 font-semibold" loading={save.isPending} disabled={changed === null} onClick={() => save.mutate({ trackIds: picks })}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
