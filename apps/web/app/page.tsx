import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Bricolage_Grotesque, Schibsted_Grotesk, Fragment_Mono } from "next/font/google";
import { Navbar } from "@/components/layout/Navbar";
import { CoverWall } from "@/components/landing/CoverWall";
import { ShowcaseSheet, TrySheet } from "@/components/landing/EntrySheet";
import { HalfStarRating } from "@/components/rating/HalfStarRating";
import { UserAvatar } from "@/components/social/UserAvatar";
import { getLandingData, type DiaryRow, type ReviewCard } from "@/lib/landing";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-landing-display", display: "swap" });
const body = Schibsted_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-landing-body", display: "swap" });
const mono = Fragment_Mono({ subsets: ["latin"], weight: "400", variable: "--font-landing-mono", display: "swap" });

const BASE_URL = process.env["NEXT_PUBLIC_APP_URL"] ?? "http://localhost:3000";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Groovelog: a diary for every album you’ve got an opinion about",
  description:
    "Rate albums and every track on them, write as much or as little as you like, and keep it all in a dated diary anyone can read.",
  alternates: { canonical: BASE_URL },
};

function PrimaryCta({ children = "Start your diary" }: { children?: React.ReactNode }) {
  return (
    <Link
      href="/register"
      className="inline-flex items-center justify-center h-12 px-6 rounded-sm bg-accent-gold text-text-inverse text-base font-semibold hover:bg-accent-amber transition-colors"
    >
      {children}
    </Link>
  );
}

function SectionHeading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[36rem]">
      <h2 className="font-display text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.02] tracking-[-0.03em] text-text-primary text-balance">
        {title}
      </h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-text-secondary text-pretty">{children}</p>}
    </div>
  );
}

function Diary({ rows, owner }: { rows: DiaryRow[]; owner: { username: string; displayName: string } }) {
  return (
    <section className="border-t border-border-default">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-24 grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <SectionHeading title="A diary, not a feed.">
            Every entry is dated, so a profile reads like a record of what someone was listening to, and when. This is{" "}
            {owner.displayName}’s, as it stands today.
          </SectionHeading>
          <Link
            href={`/user/${owner.username}`}
            className="mt-6 inline-flex text-sm font-semibold text-accent-gold hover:underline underline-offset-4"
          >
            See the whole diary
          </Link>
        </div>
        <ol className="border-t border-border-default">
          {rows.map((r) => {
            const d = r.date ? new Date(r.date) : null;
            return (
              <li key={r.entryId}>
                <Link
                  href={`/entry/${r.entryId}`}
                  className="grid grid-cols-[3.5rem_3.5rem_minmax(0,1fr)] sm:grid-cols-[4rem_4rem_minmax(0,1fr)_auto] items-center gap-x-4 py-3 border-b border-border-default hover:bg-bg-surface transition-colors"
                >
                  <span className="font-mono text-xs leading-tight text-text-secondary uppercase">
                    {d ? (
                      <>
                        {d.toLocaleDateString("en-GB", { day: "2-digit" })}
                        <br />
                        {d.toLocaleDateString("en-GB", { month: "short" })}
                      </>
                    ) : (
                      "—"
                    )}
                  </span>
                  <span className="relative block aspect-square w-full overflow-hidden bg-bg-elevated">
                    {r.album.coverUrl && <Image src={r.album.coverUrl} alt="" fill sizes="64px" className="object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-base font-semibold text-text-primary">{r.album.title}</span>
                    <span className="block truncate text-sm text-text-secondary">
                      {r.album.artist}
                      {r.trackRatingCount > 0 && <span className="sm:hidden"> · {r.trackRatingCount} tracks rated</span>}
                    </span>
                  </span>
                  <span className="hidden sm:flex flex-col items-end gap-1">
                    <HalfStarRating value={r.overallRating} readOnly size="sm" />
                    {r.trackRatingCount > 0 && (
                      <span className="text-xs text-text-secondary">{r.trackRatingCount} tracks rated</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Reviews({ reviews }: { reviews: ReviewCard[] }) {
  return (
    <section className="border-t border-border-default">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-24">
        <SectionHeading title="Lately on Groovelog" />
        <div className="mt-12 grid gap-y-12 md:grid-cols-3 md:divide-x md:divide-border-default">
          {reviews.map((r) => (
            <Link key={r.entryId} href={`/entry/${r.entryId}`} className="group block md:px-8 first:md:pl-0 last:md:pr-0">
              <div className="flex items-center gap-3">
                <span className="relative block h-14 w-14 shrink-0 overflow-hidden bg-bg-elevated">
                  {r.album.coverUrl && <Image src={r.album.coverUrl} alt="" fill sizes="56px" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-text-primary">{r.album.title}</span>
                  <span className="block truncate text-sm text-text-secondary">{r.album.artist}</span>
                </span>
              </div>
              <p className="mt-5 text-lg leading-relaxed text-text-primary line-clamp-5 group-hover:text-white">{r.reviewBody}</p>
              <div className="mt-5 flex items-center gap-2.5">
                <UserAvatar user={r.user} size="xs" />
                <span className="text-sm text-text-secondary">@{r.user.username}</span>
                <HalfStarRating value={r.overallRating} readOnly size="sm" className="ml-auto" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export default async function LandingPage() {
  const { wall, showcase, tryAlbum, diary, reviews } = await getLandingData();
  const featuredAlbum = showcase?.album ?? (tryAlbum ? { ...tryAlbum, id: "try" } : null);

  return (
    <div
      className={`${display.variable} ${body.variable} ${mono.variable} landing min-h-screen bg-bg-base`}
    >
      <Navbar />

      {/* Hero: the wall of covers is the backdrop; the copy sits in front of it. */}
      <section className="relative isolate overflow-hidden" style={{ minHeight: "calc(100svh - 3.5rem)" }}>
        <CoverWall covers={wall} />
        <div className="landing-scrim pointer-events-none absolute inset-0" aria-hidden="true" />
        <div
          className="pointer-events-none relative z-10 mx-auto flex max-w-7xl flex-col justify-end px-4 sm:px-6 pb-14 sm:pb-20 pt-[52vw] sm:pt-48"
          style={{ minHeight: "calc(100svh - 3.5rem)" }}
        >
          <div className="pointer-events-auto max-w-[46rem]">
            <h1 className="font-display text-[clamp(2.6rem,6.2vw,5.25rem)] font-extrabold leading-[0.94] tracking-[-0.035em] text-text-primary text-balance">
              Every album you’ve ever had an opinion about, in one diary.
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg sm:text-xl leading-relaxed text-text-secondary text-pretty">
              Rate the record, then every track on it. Write a line or a whole essay. Groovelog keeps it dated, on a
              profile anyone can read.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <PrimaryCta />
              <Link
                href="/login"
                className="inline-flex items-center justify-center h-12 px-6 rounded-sm border border-border-strong text-base font-semibold text-text-primary hover:bg-bg-elevated transition-colors"
              >
                Log in
              </Link>
              <span className="text-sm text-text-secondary sm:ml-2">Free. Half-stars allowed.</span>
            </div>
          </div>
        </div>
      </section>

      {/* What an entry looks like: a real one, or a real album to try. */}
      {featuredAlbum && (showcase || tryAlbum) && (
        <section className="border-t border-border-default">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-24 grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <SectionHeading title="Rate the album. Then rate every track on it.">
                Your overall score is your verdict. The track ratings show your working.{" "}
                {showcase
                  ? `This is a real entry from ${showcase.user.displayName}’s diary.`
                  : "Try it on a real record below."}
              </SectionHeading>
              <div className="mt-10 max-w-[26rem]">
                <div className="relative aspect-square w-full overflow-hidden bg-bg-elevated">
                  {featuredAlbum.coverUrl && (
                    <Image src={featuredAlbum.coverUrl} alt={`${featuredAlbum.title} cover`} fill sizes="(min-width: 1024px) 26rem, 90vw" className="object-cover" />
                  )}
                </div>
                <p className="mt-4 font-display text-2xl font-bold tracking-[-0.02em] text-text-primary">{featuredAlbum.title}</p>
                <p className="text-text-secondary">
                  {featuredAlbum.artist}
                  {featuredAlbum.releaseYear && ` · ${featuredAlbum.releaseYear}`}
                  {` · ${featuredAlbum.totalTracks} tracks`}
                </p>
              </div>
            </div>
            <div className="lg:pt-2">{showcase ? <ShowcaseSheet entry={showcase} /> : tryAlbum && <TrySheet album={tryAlbum} />}</div>
          </div>
        </section>
      )}

      {showcase && diary.length >= 3 && <Diary rows={diary} owner={showcase.user} />}

      {reviews.length >= 2 && <Reviews reviews={reviews} />}

      {/* Close */}
      <section className="border-t border-border-default">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-28 flex flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
          <h2 className="font-display text-[clamp(2.25rem,5vw,4rem)] font-extrabold leading-[0.98] tracking-[-0.035em] text-text-primary max-w-[18ch] text-balance">
            Your first entry takes about a minute.
          </h2>
          <PrimaryCta />
        </div>
      </section>

      <footer className="border-t border-border-default">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between text-sm text-text-secondary">
          <div className="flex items-center gap-2.5">
            <Image src="/logo.png" alt="" width={24} height={24} unoptimized />
            <span className="font-display font-bold text-text-primary">Groovelog</span>
          </div>
          <p>Album data and artwork from Spotify.</p>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-text-primary">Log in</Link>
            <Link href="/register" className="hover:text-text-primary">Join</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
