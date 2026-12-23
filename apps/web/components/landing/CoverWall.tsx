import Image from "next/image";
import type { WallCover } from "@/lib/landing";

const COLS = 8;

/**
 * Full-bleed wall of real album covers behind the hero.
 * Covers resolve in one diagonal sweep on load (see .wall-cover in globals.css);
 * each one names its album on hover, so the wall reads as real records, not texture.
 */
export function CoverWall({ covers }: { covers: WallCover[] }) {
  if (covers.length === 0) return null;

  return (
    <div className="landing-wall absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-px bg-bg-base">
        {covers.map((cover, i) => {
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          return (
            <div
              key={cover.key}
              className="wall-cover group relative aspect-square overflow-hidden bg-bg-surface"
              style={{ animationDelay: `${(col + row) * 45}ms` }}
            >
              <Image
                src={cover.coverUrl}
                alt=""
                fill
                sizes="(min-width: 1024px) 12.5vw, (min-width: 640px) 17vw, 25vw"
                className="object-cover transition-[filter,transform] duration-500 ease-out group-hover:scale-[1.03] group-hover:brightness-110"
                priority={i < 16}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full bg-bg-base/90 px-2.5 py-2 transition-transform duration-300 ease-out group-hover:translate-y-0">
                <p className="truncate text-[13px] font-semibold text-text-primary leading-tight">{cover.title}</p>
                <p className="truncate text-xs text-text-secondary leading-tight">{cover.artist}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
