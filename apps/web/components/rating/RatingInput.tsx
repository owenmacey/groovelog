"use client";

import { useState } from "react";
import { cn, formatRating } from "@/lib/utils";
import { Star, starFill } from "./HalfStarRating";

const cells = {
  /** One track in a list. */
  track: "h-12 w-10 sm:h-11 sm:w-8",
  /** The whole album. */
  album: "h-14 w-12",
};

/**
 * Stars to rate with. Tap or click one, or press and slide until the number is right.
 * The whole strip counts, with no gaps between stars, so each half is as easy to hit as it can be.
 */
export function RatingInput({
  value,
  onChange,
  label,
  size = "track",
  className,
}: {
  /** 1–10, shown as 0.5–5 stars. */
  value: number | null;
  onChange: (rawValue: number) => void;
  /** What's being rated, for screen readers. */
  label: string;
  size?: keyof typeof cells;
  className?: string;
}) {
  /** What the pointer is over, before it's chosen. */
  const [preview, setPreview] = useState<number | null>(null);
  const shown = preview ?? value;

  const valueAt = (e: React.PointerEvent<HTMLElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    return Math.min(10, Math.max(1, Math.ceil(((e.clientX - left) / width) * 10)));
  };

  const keys: Record<string, number> = {
    ArrowRight: Math.min(10, (value ?? 0) + 1),
    ArrowUp: Math.min(10, (value ?? 0) + 1),
    ArrowLeft: Math.max(1, (value ?? 0) - 1),
    ArrowDown: Math.max(1, (value ?? 0) - 1),
    Home: 1,
    End: 10,
  };

  return (
    <div className={cn("flex items-center", className)}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={(value ?? 0) / 2}
        aria-valuetext={value === null ? "Not rated" : `${formatRating(value)} out of 5 stars`}
        // pan-y: swiping up or down over the stars still scrolls the page.
        className="flex cursor-pointer touch-pan-y select-none rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-gold"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setPreview(valueAt(e));
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || e.currentTarget.hasPointerCapture(e.pointerId)) setPreview(valueAt(e));
        }}
        onPointerUp={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          onChange(valueAt(e));
          setPreview(null);
        }}
        // The page started scrolling instead, so nothing was chosen.
        onPointerCancel={() => setPreview(null)}
        onPointerLeave={() => setPreview(null)}
        onKeyDown={(e) => {
          const next = keys[e.key];
          if (next === undefined) return;
          e.preventDefault();
          onChange(next);
        }}
      >
        {([1, 2, 3, 4, 5] as const).map((pos) => (
          <span key={pos} className={cn("flex shrink-0 items-center", cells[size])}>
            <Star fill={starFill(pos, shown ?? 0)} className="aspect-square w-full" />
          </span>
        ))}
      </div>
      {/* Always takes up its space, so nothing moves when a rating appears. */}
      <span
        aria-hidden
        className={cn("shrink-0 text-right font-semibold tabular-nums text-text-primary", size === "album" ? "w-11 text-xl" : "w-9 text-base")}
      >
        {shown === null ? "" : formatRating(shown)}
      </span>
    </div>
  );
}
