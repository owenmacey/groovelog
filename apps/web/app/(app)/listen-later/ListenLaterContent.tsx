"use client";

import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { trpc } from "@/lib/trpc";

type Saved = inferRouterOutputs<AppRouter>["listenLater"]["list"][number];

const grid = "mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-4 lg:grid-cols-5 lg:gap-x-6";

export function ListenLaterContent() {
  // Always asked for afresh: logging an album elsewhere takes it off.
  const saved = trpc.listenLater.list.useQuery(undefined, { staleTime: 0 });

  return (
    <div className="pb-16 pt-2 sm:pt-4">
      <h1 className="font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl">Listen later</h1>
      {saved.isLoading ? (
        <div role="status" aria-label="Loading your list" className={grid}>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="skeleton aspect-square rounded-none" />
          ))}
        </div>
      ) : !saved.data ? (
        <div className="mt-6">
          <p className="text-text-secondary">Your list didn’t load. Try again in a minute.</p>
          <Button variant="secondary" className="mt-5 h-11 rounded-sm font-semibold" onClick={() => void saved.refetch()}>
            Try again
          </Button>
        </div>
      ) : saved.data.length === 0 ? (
        <div className="mt-6">
          <p className="max-w-[52ch] text-lg text-text-primary">
            Nothing saved yet. When you see an album you haven’t heard, press the bookmark and it’s kept here. Only you can see this list.
          </p>
          <Link
            href="/search"
            className="mt-6 inline-flex h-11 items-center rounded-sm bg-accent-gold px-5 text-[15px] font-semibold text-text-inverse transition-colors hover:bg-accent-amber"
          >
            Find an album
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-3 max-w-[60ch] text-text-secondary">Only you can see this. An album comes off the list once you’ve logged it.</p>
          <ul className={grid}>
            {saved.data.map((album) => (
              <SavedAlbum key={album.spotifyId} album={album} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function SavedAlbum({ album }: { album: Saved }) {
  const utils = trpc.useUtils();
  const change = trpc.listenLater.set.useMutation({
    onSuccess: async (_, sent) => {
      if (!sent.saved) {
        utils.listenLater.list.setData(undefined, (old) => old?.filter((a) => a.spotifyId !== album.spotifyId));
        toast(`Took ${album.title} off your list`, {
          action: { label: "Undo", onClick: () => change.mutate({ albumSpotifyId: album.spotifyId, saved: true }) },
        });
      }
      await utils.listenLater.invalidate();
    },
    onError: () => toast.error("That didn’t save. Try again in a minute."),
  });
  const year = album.releaseDate?.slice(0, 4);

  return (
    <li className="min-w-0">
      <Link href={`/album/${album.spotifyId}`} className="group block">
        <div className="aspect-square bg-bg-elevated">
          {album.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={album.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          )}
        </div>
        <p className="mt-2.5 line-clamp-2 break-words text-[15px] font-semibold leading-snug text-text-primary underline-offset-4 group-hover:underline">
          {album.title}
        </p>
        <p className="mt-0.5 truncate text-sm text-text-secondary">{[album.artist, year].filter(Boolean).join(", ")}</p>
      </Link>
      <button
        type="button"
        disabled={change.isPending}
        aria-label={`Take ${album.title} off your list`}
        onClick={() => change.mutate({ albumSpotifyId: album.spotifyId, saved: false })}
        className="-ml-1 mt-0.5 inline-flex h-10 items-center gap-1.5 rounded-sm px-1 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold disabled:opacity-60"
      >
        <X className="h-4 w-4" aria-hidden />
        Remove
      </button>
    </li>
  );
}
