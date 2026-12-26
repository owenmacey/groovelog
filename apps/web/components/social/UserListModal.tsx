"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { PersonRow } from "@/components/search/PersonRow";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";

/** Who follows someone, or who they follow: a sheet from the bottom on phones, a panel in the middle elsewhere. */
export function UserListModal({ userId, name, mode, onClose }: { userId: string; name: string | null; mode: "followers" | "following"; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const openedFrom = document.activeElement;
    panelRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onCloseRef.current();
      if (e.key !== "Tab" || !panelRef.current) return;
      // Tab goes round inside the panel, not off into the page behind it.
      const stops = panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
      const [first, last] = [stops[0], stops[stops.length - 1]];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === panelRef.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      if (openedFrom instanceof HTMLElement) openedFrom.focus();
    };
  }, []);

  const input = { userId, limit: 20 };
  const followers = trpc.user.getFollowers.useInfiniteQuery(input, { enabled: mode === "followers", getNextPageParam: (page) => page.nextCursor });
  const following = trpc.user.getFollowing.useInfiniteQuery(input, { enabled: mode === "following", getNextPageParam: (page) => page.nextCursor });
  const list = mode === "followers" ? followers : following;
  const people = list.data?.pages.flatMap((p) => p.items) ?? [];
  const title = mode === "followers" ? "Followers" : "Following";
  const empty =
    mode === "followers"
      ? name === null ? "No one follows you yet." : `No one follows ${name} yet.`
      : name === null ? "You’re not following anyone yet." : `${name} isn’t following anyone yet.`;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="sheet-backdrop absolute inset-0 cursor-default bg-[rgba(13,12,10,0.8)]" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet-panel relative flex max-h-[80dvh] min-h-[16rem] w-full flex-col border border-border-default bg-bg-surface focus:outline-none sm:max-w-[28rem]"
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border-default py-3 pl-5 pr-3">
          <h2 className="font-display text-xl font-bold tracking-[-0.01em] text-text-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2">
          {list.isLoading ? (
            <div role="status" aria-label="Loading people" className="skeleton my-3 h-40 w-full rounded-sm" />
          ) : list.isError && people.length === 0 ? (
            <p className="py-6 text-text-secondary">This list didn’t load. Try again in a minute.</p>
          ) : people.length === 0 ? (
            <p className="py-6 text-text-secondary">{empty}</p>
          ) : (
            <ul className="divide-y divide-border-default">
              {people.map((p) => (
                <PersonRow key={p.id} person={p} />
              ))}
            </ul>
          )}
          {list.hasNextPage && (
            <Button variant="secondary" className="mb-4 mt-3 h-11 rounded-sm font-semibold" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              Show more
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
