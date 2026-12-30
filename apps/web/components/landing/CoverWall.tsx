import Image, { getImageProps } from "next/image";
import type { WallCover } from "@/lib/landing";
import { WallPause } from "./WallPause";


/**
 * Full-bleed wall of real album covers behind the hero.
 * Covers resolve in one diagonal sweep on load (see .wall-cover in globals.css);
 * each one names its album on hover, so the wall reads as real records, not texture.
 * With `moving`, the rows drift slowly instead (landing hero only).
 */
export function CoverWall({
  covers,
  cols = 8,
  gridClassName = "grid-cols-4 sm:grid-cols-6 lg:grid-cols-8",
  sizes = "(min-width: 1024px) 12.5vw, (min-width: 640px) 17vw, 25vw",
  moving = false,
}: {
  covers: WallCover[];
  /** Widest column count, used to stagger the load sweep diagonally. */
  cols?: number;
  gridClassName?: string;
  sizes?: string;
  /** Rows drift slowly, alternating left and right (landing hero only). */
  moving?: boolean;
}) {
  if (covers.length === 0) return null;
  if (moving) return <MovingWall covers={covers} sizes={sizes} />;

  return (
    <div className="landing-wall absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className={`grid ${gridClassName} gap-px bg-bg-base`}>
        {covers.map((cover, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          return (
            <div
              key={cover.key}
              className="wall-cover group relative aspect-square overflow-hidden bg-bg-surface"
              style={{ animationDelay: `${(col + row) * 45}ms` }}
            >
              <CoverTile cover={cover} sizes={sizes} priority={i < 16} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Enough rows to cover a phone-height hero at 4 columns; wider screens clip the extras. */
const ROWS = 9;
/** Covers per row: more than the widest screen shows (8), so a row never shows its own repeat. */
const PER_ROW = 12;

/**
 * The hero wall in motion: each row is its covers twice over, sliding by half its
 * width so the loop is seamless. Rows alternate direction. The whole wall pauses
 * when a mouse rests on a cover (WallPause), and stands still for reduced-motion settings
 * (see .wall-track in globals.css).
 */
function MovingWall({ covers, sizes }: { covers: WallCover[]; sizes: string }) {
  const rows = Array.from({ length: ROWS }, (_, r) => {
    // Rows past the first pass over the covers start half a row along, so
    // repeats don't stack directly under the same album.
    const start = r * PER_ROW + Math.floor((r * PER_ROW) / covers.length) * (PER_ROW / 2);
    return Array.from({ length: PER_ROW }, (_, k) => covers[(start + k) % covers.length]!);
  });

  return (
    <div className="landing-wall wall-moving absolute inset-0 overflow-hidden bg-bg-base" aria-hidden="true">
      <WallPause />
      {rows.map((row, r) => (
        <div key={r} className="wall-row">
          <div className={`wall-track ${r % 2 === 1 ? "wall-track-reverse" : ""}`}>
            {[...row, ...row].map((cover, k) => {
              const col = k % PER_ROW;
              return (
                <div
                  key={`${r}-${k}`}
                  className="wall-cover wall-tile group relative aspect-square shrink-0 overflow-hidden bg-bg-surface"
                  style={{ animationDelay: `${(col + r) * 45}ms` }}
                >
                  <CoverTile cover={cover} sizes={sizes} lean eager={k < 4} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const COVER_CLASS = "object-cover transition-[filter,transform] duration-500 ease-out group-hover:scale-[1.03] group-hover:brightness-110";

/**
 * The moving wall holds 216 images, so each one is kept short: next/image would list 11 sizes up to
 * 3840px for every cover, which made the page 940 KB of HTML. These three cover every screen.
 */
const LEAN_WIDTHS = /&w=(256|384|640)&/;
function LeanCover({ src, sizes, eager }: { src: string; sizes: string; eager: boolean }) {
  const { props } = getImageProps({ src, alt: "", width: 384, height: 384, sizes });
  const all = (props.srcSet ?? "").split(", ").filter((s) => LEAN_WIDTHS.test(s));
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      sizes={sizes}
      srcSet={all.join(", ")}
      src={all[0]?.split(" ")[0] ?? src}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`absolute inset-0 h-full w-full ${COVER_CLASS}`}
    />
  );
}

function CoverTile({ cover, sizes, priority = false, lean = false, eager = false }: { cover: WallCover; sizes: string; priority?: boolean; lean?: boolean; eager?: boolean }) {
  return (
    <>
      {lean ? <LeanCover src={cover.coverUrl} sizes={sizes} eager={eager} /> : <Image
        src={cover.coverUrl}
        alt=""
        fill
        sizes={sizes}
        className={COVER_CLASS}
        priority={priority}
      />}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-full bg-[rgba(13,12,10,0.90)] px-2.5 py-2 transition-transform duration-300 ease-out group-hover:translate-y-0">
        <p className="truncate text-[13px] font-semibold text-text-primary leading-tight">{cover.title}</p>
        <p className="truncate text-xs text-text-secondary leading-tight">{cover.artist}</p>
      </div>
    </>
  );
}
