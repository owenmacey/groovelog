"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/** "← Back" at the top of a page. `fallback` is where to go when the page was opened straight from a link. */
export function BackButton({ fallback = "/" }: { fallback?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallback);
      }}
      className="-ml-2 -mt-4 mb-3 inline-flex h-10 items-center gap-1.5 rounded-sm px-2 text-sm font-medium text-text-secondary transition-colors hover:text-text-primary"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      Back
    </button>
  );
}
