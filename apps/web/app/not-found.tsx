import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/layout/PageShell";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageShell maxWidth="lg">
      <div className="py-20">
        <h1 className="font-display text-3xl font-bold tracking-[-0.02em] sm:text-4xl">There’s nothing at this address.</h1>
        <p className="mt-3 text-text-secondary">The link might be wrong, or the page was deleted.</p>
        <Link
          href="/search"
          className="mt-8 inline-flex h-11 items-center rounded-sm border border-border-default bg-bg-elevated px-5 text-[15px] font-semibold text-text-primary transition-colors hover:border-border-strong"
        >
          Browse albums
        </Link>
      </div>
    </PageShell>
  );
}
