"use client";

import Link from "next/link";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@groovelog/api";
import { TrackBars, hasShape } from "@/components/entry/TrackBars";
import { average } from "@/components/landing/EntrySheet";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { useTimeZone } from "@/lib/use-time-zone";
import { formatDay, formatRating } from "@/lib/utils";

type LogEntry = inferRouterOutputs<AppRouter>["entry"]["listUserEntries"]["items"][number];

/** The day they listened, or the day they logged it when they didn't say. */
function dayOf(entry: LogEntry): string | Date {
  return entry.listenedAt ?? entry.publishedAt ?? new Date();
}

/** A member's log, grouped by month, newest first. */
export function LogTimeline({ entries }: { entries: LogEntry[] }) {
  const timeZone = useTimeZone();
  const months: { label: string; entries: LogEntry[] }[] = [];
  for (const entry of entries) {
    const label = formatDay(dayOf(entry), timeZone, { month: "long", year: "numeric" });
    const last = months.at(-1);
    if (last?.label === label) last.entries.push(entry);
    else months.push({ label, entries: [entry] });
  }

  return (
    <div className="space-y-8 lg:space-y-0">
      {months.map((month) => (
        <section key={month.label} className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:border-t lg:border-border-default">
          <h3 className="pb-2 text-[15px] font-semibold text-text-primary lg:sticky lg:top-14 lg:self-start lg:py-6">{month.label}</h3>
          <ol className="divide-y divide-border-default border-t border-border-default lg:border-t-0">
            {month.entries.map((entry) => (
              <LogRow key={entry.id} entry={entry} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

function LogRow({ entry }: { entry: LogEntry }) {
  const timeZone = useTimeZone();
  const day = dayOf(entry);
  const trackAvg = average(entry.tracks.flatMap((t) => (t.rating === null ? [] : [t.rating])));

  return (
    <li className="group relative grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-4 py-5 sm:grid-cols-[2rem_5.5rem_minmax(0,1fr)_10rem] sm:gap-x-6 sm:py-6">
      <p className="hidden pt-0.5 text-[15px] text-text-secondary sm:block">
        <span className="sr-only">{formatDay(day, timeZone, { month: "long" })} </span>
        {formatDay(day, timeZone, { day: "numeric" })}
      </p>
      <div className="aspect-square self-start bg-bg-elevated">
        {entry.album.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={entry.album.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0">
        <h4 className="text-base font-semibold leading-snug sm:text-[17px]">
          {/* The link covers the whole row. */}
          <Link href={`/entry/${entry.id}`} className="underline-offset-4 after:absolute after:inset-0 group-hover:underline">
            {entry.album.title}
          </Link>
        </h4>
        <p className="text-sm text-text-secondary">
          {entry.album.artist.name}
          <span className="sm:hidden">, {formatDay(day, timeZone, { day: "numeric", month: "short" })}</span>
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm">
          {entry.overallRating !== null && (
            <span className="flex items-center gap-2 text-[15px] font-semibold text-accent-gold">
              <span aria-hidden="true">
                <HalfStarRating value={entry.overallRating} size="sm" />
              </span>
              <span className="sr-only">Overall </span>
              {formatRating(entry.overallRating)}
            </span>
          )}
          {trackAvg !== null && <span className="text-text-secondary">Track average {formatRating(trackAvg)}</span>}
        </p>
        {entry.reviewSnippet && (
          <p className="mt-2 line-clamp-2 max-w-[62ch] break-words text-[15px] leading-relaxed text-text-primary">{entry.reviewSnippet}</p>
        )}
      </div>
      {hasShape(entry.tracks) && <TrackBars tracks={entry.tracks} className="relative hidden h-12 self-start sm:flex" />}
    </li>
  );
}
