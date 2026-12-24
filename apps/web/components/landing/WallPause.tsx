"use client";

import { useEffect, useRef } from "react";

/** How long the pointer has to rest on one cover before the wall stops. */
const REST_MS = 500;

/**
 * Pauses the moving cover wall (its parent element) only when a mouse rests on a
 * cover, so a pointer passing over it, or parked near the buttons, doesn't freeze
 * it. Moving to another cover or off the wall starts it again. Touch screens never
 * pause it: a tap would otherwise leave it stuck.
 */
export function WallPause() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const wall = ref.current?.parentElement;
    if (!wall || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let timer: number | undefined;
    let pausedOn: Element | null = null;

    const resume = () => {
      window.clearTimeout(timer);
      pausedOn = null;
      wall.classList.remove("is-paused");
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const tile = e.target instanceof Element ? e.target.closest(".wall-tile") : null;
      if (pausedOn && tile === pausedOn) return; // still reading the same cover
      resume();
      if (!tile) return;
      timer = window.setTimeout(() => {
        pausedOn = tile;
        wall.classList.add("is-paused");
      }, REST_MS);
    };

    wall.addEventListener("pointermove", onMove);
    wall.addEventListener("pointerleave", resume);
    return () => {
      resume();
      wall.removeEventListener("pointermove", onMove);
      wall.removeEventListener("pointerleave", resume);
    };
  }, []);

  return <span ref={ref} hidden />;
}
