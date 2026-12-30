"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { loadSpotifyPlayer, type SpotifyController } from "@/lib/spotify-player";

export type SnippetTrack = { spotifyId: string; title: string };

/** One Spotify player for a whole tracklist. Nothing is loaded from Spotify until `press` is first called. */
export function useSnippetPlayer() {
  const [track, setTrack] = useState<SnippetTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const controller = useRef<SpotifyController | null>(null);
  /** The song last asked for, which may have changed while the player was loading. */
  const wanted = useRef<string | null>(null);
  /** When a pause was asked for. Spotify can miss one that arrives just as a song starts. */
  const pausedAt = useRef(0);
  /** The preview played to its end, so the next press starts it over. */
  const ended = useRef(false);
  /** Goes up each time the player is closed, so one still loading knows not to appear. */
  const session = useRef(0);

  const close = useCallback(() => {
    session.current += 1;
    wanted.current = null;
    controller.current?.destroy();
    controller.current = null;
    setTrack(null);
    setIsPlaying(false);
    setFailed(false);
  }, []);
  useEffect(() => close, [close]);

  async function start(first: string) {
    const mine = session.current;
    try {
      const api = await loadSpotifyPlayer();
      if (session.current !== mine || !boxRef.current) return;
      // Spotify swaps the element it's given for its own, so it gets one React doesn't look after.
      const slot = document.createElement("div");
      boxRef.current.replaceChildren(slot);
      api.createController(slot, { uri: `spotify:track:${wanted.current ?? first}`, width: "100%", height: "80" }, (created) => {
        if (session.current !== mine) return created.destroy();
        controller.current = created;
        let loaded = wanted.current ?? first;
        created.addListener("ready", () => {
          if (session.current !== mine) return;
          if (wanted.current && wanted.current !== loaded) {
            loaded = wanted.current;
            created.loadUri(`spotify:track:${loaded}`);
          }
          created.play();
        });
        created.addListener("playback_update", (e) => {
          if (session.current !== mine) return;
          // Spotify doesn't report a pause at the end, only that it's at the last second.
          ended.current = e.data.duration > 0 && e.data.position >= e.data.duration;
          if (ended.current) setIsPlaying(false);
          else if (!e.data.isPaused && Date.now() - pausedAt.current < 1500) created.pause();
          else setIsPlaying(!e.data.isPaused);
        });
      });
    } catch {
      if (session.current === mine) setFailed(true);
    }
  }

  /** The play button beside a song: starts it, or pauses and resumes the one already in the player. */
  function press(next: SnippetTrack) {
    if (next.spotifyId === wanted.current && !failed) {
      if (isPlaying) {
        pausedAt.current = Date.now();
        setIsPlaying(false);
        controller.current?.pause();
      } else {
        pausedAt.current = 0;
        if (ended.current) {
          ended.current = false;
          controller.current?.loadUri(`spotify:track:${next.spotifyId}`);
          controller.current?.play();
        } else controller.current?.resume();
      }
      return;
    }
    const isOpen = wanted.current !== null && !failed;
    wanted.current = next.spotifyId;
    pausedAt.current = 0;
    ended.current = false;
    setTrack(next);
    setIsPlaying(false);
    setFailed(false);
    if (!isOpen) void start(next.spotifyId);
    else if (controller.current) {
      controller.current.loadUri(`spotify:track:${next.spotifyId}`);
      controller.current.play();
    }
  }

  return { track, isPlaying, failed, boxRef, press, close };
}

/** Where the player appears. Spotify's own design, which their rules say to leave as it is. */
export function SnippetPlayer({ track, failed, boxRef, close }: ReturnType<typeof useSnippetPlayer>) {
  if (!track) return null;
  return (
    <section aria-label="Song preview" className="mb-3 flex items-center gap-2">
      <div className="min-w-0 flex-1">
        {failed ? (
          <p role="alert" className="text-sm text-text-secondary">
            Spotify’s player didn’t load.{" "}
            <a
              href={`https://open.spotify.com/track/${track.spotifyId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-text-primary underline underline-offset-4"
            >
              Listen on Spotify
            </a>
          </p>
        ) : (
          <div ref={boxRef} className="h-20 [&_iframe]:block" />
        )}
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Close the player"
        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-sm text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>
    </section>
  );
}
