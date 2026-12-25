import { cn } from "@/lib/utils";

// Raw value: 1–10 (stored as int); displayed as 0.5–5.0 stars.
// Star position i (1–5): left half = i*2−1, right half = i*2.

type Fill = "full" | "half" | "empty";
type Size = "sm" | "md" | "lg";

const starSizes: Record<Size, string> = {
  sm: "w-4 h-4",
  md: "w-5 h-5",
  lg: "w-7 h-7",
};

const clipPaths: Record<Fill, string> = {
  full: "inset(0 0% 0 0)",
  half: "inset(0 50% 0 0)",
  empty: "inset(0 100% 0 0)",
};

export function starFill(pos: number, rawValue: number): Fill {
  if (rawValue >= pos * 2) return "full";
  if (rawValue >= pos * 2 - 1) return "half";
  return "empty";
}

function StarSVG({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-full h-full" aria-hidden>
      <polygon
        points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Spans, not divs, so the stars can sit inside a paragraph.
export function Star({ fill, className }: { fill: Fill; className?: string }) {
  return (
    <span className={cn("relative block flex-shrink-0", className)}>
      {/* Dim empty star underneath */}
      <span className="block text-text-tertiary">
        <StarSVG filled={false} />
      </span>
      {/* Gold filled star: clip-path controls how much is visible */}
      <span
        className="absolute inset-0 block text-accent-gold"
        style={{ clipPath: clipPaths[fill], transition: "clip-path 120ms ease-out" }}
      >
        <StarSVG filled />
      </span>
    </span>
  );
}

/** A rating shown as stars. To let someone choose one, use RatingInput. */
export function HalfStarRating({ value, size = "md", className }: { value: number | null; size?: Size; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((pos) => (
        <Star key={pos} fill={starFill(pos, value ?? 0)} className={starSizes[size]} />
      ))}
    </span>
  );
}
