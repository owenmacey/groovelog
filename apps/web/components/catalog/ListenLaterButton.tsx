"use client";

import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";

/**
 * Saving an album to the viewer's private Listen later list. It changes straight away and goes back if saving fails.
 * `canSave` is false for visitors, for albums already in their log, and until we know.
 */
export function useListenLater(albumSpotifyId: string) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data: me } = trpc.auth.me.useQuery();
  const { data: ids } = trpc.listenLater.ids.useQuery(undefined, { enabled: !!me });
  const { data: logged } = trpc.entry.listMyAlbumIds.useQuery(undefined, { enabled: !!me });
  const saved = ids?.includes(albumSpotifyId) ?? false;

  const mark = (id: string, on: boolean) =>
    utils.listenLater.ids.setData(undefined, (old) => old && (on ? [...old.filter((x) => x !== id), id] : old.filter((x) => x !== id)));

  const change = trpc.listenLater.set.useMutation({
    onMutate: async (sent) => {
      await utils.listenLater.ids.cancel();
      mark(sent.albumSpotifyId, sent.saved);
    },
    onSuccess: (_, sent) => {
      if (sent.saved) toast.success("Saved to Listen later", { action: { label: "See list", onClick: () => router.push("/listen-later") } });
      else toast("Taken off Listen later");
      void utils.listenLater.list.invalidate();
    },
    onError: (err, sent) => {
      mark(sent.albumSpotifyId, !sent.saved);
      toast.error(err.data?.code === "BAD_REQUEST" ? err.message : "That didn’t save. Try again in a minute.");
    },
  });

  return {
    canSave: !!me && !!ids && !!logged && !logged.includes(albumSpotifyId),
    saved,
    toggle: () => {
      if (!change.isPending) change.mutate({ albumSpotifyId, saved: !saved });
    },
  };
}

/** The bookmark on its own (feed), or with words beside it (album and entry pages). Shows nothing when it can't be used. */
export function ListenLaterButton({
  albumSpotifyId,
  albumTitle,
  iconOnly = false,
  className,
}: {
  albumSpotifyId: string;
  albumTitle: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const { canSave, saved, toggle } = useListenLater(albumSpotifyId);
  if (!canSave) return null;
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Listen later: ${albumTitle}`}
      title={iconOnly ? "Listen later" : undefined}
      onClick={toggle}
      className={cn(className, iconOnly && saved && "text-accent-gold hover:text-accent-gold")}
    >
      <Bookmark
        className={cn(iconOnly ? "h-6 w-6" : "h-4 w-4", saved && "text-accent-gold")}
        fill={saved ? "currentColor" : "none"}
        aria-hidden
      />
      {!iconOnly && (saved ? "On your list" : "Listen later")}
    </button>
  );
}

/**
 * The bookmark over a cover on a wall. Appears on hover or keyboard focus, and stays once saved.
 * Phones only see saved ones: there the cover opens the album, which has the full button.
 */
export function ListenLaterOnCover({ albumSpotifyId, albumTitle }: { albumSpotifyId: string; albumTitle: string }) {
  const { canSave, saved, toggle } = useListenLater(albumSpotifyId);
  if (!canSave) return null;
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Listen later: ${albumTitle}`}
      title="Listen later"
      onClick={toggle}
      className={cn(
        "absolute right-1.5 top-1.5 z-10 h-9 w-9 items-center justify-center rounded-sm bg-[rgba(13,12,10,0.90)] text-text-primary transition-opacity hover:text-accent-gold focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold",
        saved ? "inline-flex text-accent-gold" : "hidden opacity-0 group-hover/tile:opacity-100 [@media(hover:hover)]:inline-flex"
      )}
    >
      <Bookmark className="h-5 w-5" fill={saved ? "currentColor" : "none"} aria-hidden />
    </button>
  );
}
