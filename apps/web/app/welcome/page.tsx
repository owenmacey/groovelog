import type { Metadata } from "next";
import { WelcomeFlow } from "@/components/onboarding/WelcomeFlow";
import type { WallAlbum } from "@/components/onboarding/types";
import { redesignFonts } from "@/lib/fonts";
import { getCuratedCovers } from "@/lib/landing";
import { getGenreTiles, getPopularArtists } from "@/lib/onboarding";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

/** Well-known records used to top up a short wall, or as the whole wall when preferences are skipped. */
async function loadFallback(): Promise<WallAlbum[]> {
  try {
    const covers = await Promise.race([
      getCuratedCovers(),
      new Promise<[]>((resolve) => setTimeout(() => resolve([]), 4000)),
    ]);
    return covers.map((c) => ({
      spotifyId: c.key.replace(/^sp-/, ""),
      title: c.title,
      artist: c.artist,
      coverUrl: c.coverUrl,
      year: null,
    }));
  } catch {
    return [];
  }
}

function withTimeout<T>(promise: Promise<T>, fallback: T, ms = 6000): Promise<T> {
  return Promise.race([promise.catch(() => fallback), new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

export default async function WelcomePage({ searchParams }: { searchParams: { restart?: string; returning?: string } }) {
  const [fallback, popularArtists, genreTiles] = await Promise.all([
    loadFallback(),
    withTimeout(getPopularArtists(), []),
    withTimeout(getGenreTiles(), []),
  ]);
  return (
    <div className={`${redesignFonts} landing min-h-screen bg-bg-base`}>
      {/* ?restart: change your picks, from Browse or Settings. ?returning: sent from the feed, never did this. */}
      <WelcomeFlow
        fallback={fallback}
        popularArtists={popularArtists}
        genreTiles={genreTiles}
        restart={searchParams.restart !== undefined}
        returning={searchParams.returning !== undefined}
      />
    </div>
  );
}
