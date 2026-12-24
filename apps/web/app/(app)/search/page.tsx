import { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { SearchContent } from "./SearchContent";
import { SearchSkeleton } from "./SearchSkeleton";

export const metadata: Metadata = {
  title: "Browse albums",
  description: "Find an album to log: browse covers by genre, or search for any album, artist, song or member.",
};

/** Not in a PageShell, because the wall of covers runs the full width of the window. */
export default function SearchPage() {
  return (
    <div className="min-h-screen bg-bg-base">
      <Navbar />
      <Suspense fallback={<SearchSkeleton />}>
        <SearchContent />
      </Suspense>
    </div>
  );
}
