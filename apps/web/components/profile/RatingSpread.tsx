/** Fewer track ratings than this don't say anything about how someone rates. */
const MIN_RATINGS = 20;

/** Rows of the breakdown; `from`/`to` are stored ratings (1–10, twice the stars). */
const ROWS = [
  { stars: "5", from: 10, to: 10 },
  { stars: "4 – 4.5", from: 8, to: 9 },
  { stars: "3 – 3.5", from: 6, to: 7 },
  { stars: "2 – 2.5", from: 4, to: 5 },
  { stars: "0.5 – 1.5", from: 1, to: 3 },
];

/**
 * How many ratings there are at each star level (a member's tracks, or an album's members), laid out like the breakdown on a product
 * or app review page. Sideways on purpose: upright bars on this site mean one album's tracks in order.
 */
export function RatingSpread({
  spread,
  heading,
  albumAverage = null,
  min = MIN_RATINGS,
  unit = "track",
}: {
  /** Ten counts, one for each stored rating from 1 to 10. */
  spread: number[];
  heading: string;
  albumAverage?: string | null;
  /** Shown only once there are this many ratings. */
  min?: number;
  /** What is being counted, in the singular. */
  unit?: string;
}) {
  const total = spread.reduce((a, b) => a + b, 0);
  if (total < min) return null;
  const rows = ROWS.map((r) => ({ ...r, count: spread.slice(r.from - 1, r.to).reduce((a, b) => a + b, 0) }));
  const most = Math.max(...rows.map((r) => r.count));

  return (
    <section className="min-w-0">
      <h2 className="mb-4 break-words font-display text-xl font-bold tracking-[-0.01em]">{heading}</h2>
      <ul className="space-y-3.5 text-[15px] text-text-secondary">
        {rows.map((r) => (
          <li key={r.stars} className="grid grid-cols-[5.5rem_minmax(0,1fr)_5.25rem] items-center gap-x-3 leading-tight">
            <span className="whitespace-nowrap">
              {r.stars} <span aria-hidden="true" >★</span>
              <span className="sr-only">stars</span>
            </span>
            <span aria-hidden="true" className="h-2.5 bg-bg-elevated">
              {r.count > 0 && <span className="block h-full bg-accent-gold-dim" style={{ width: `max(3px, ${(r.count / most) * 100}%)` }} />}
            </span>
            <span className="whitespace-nowrap text-right">
              {r.count} {r.count === 1 ? unit : `${unit}s`}
            </span>
          </li>
        ))}
      </ul>
      {albumAverage && (
        <p className="mt-5 text-[15px] text-text-secondary">
          Albums average <span className="font-semibold text-text-primary">{albumAverage}</span>
        </p>
      )}
    </section>
  );
}
