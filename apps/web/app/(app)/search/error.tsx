"use client";

import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/Button";

export default function SearchError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <PageShell maxWidth="lg">
      <div className="py-20">
        <h1 className="font-display text-3xl font-bold tracking-[-0.02em]">Search isn’t working right now.</h1>
        <p className="mt-3 text-text-secondary">Something went wrong on our side.</p>
        <Button className="mt-6 h-10 rounded-sm font-semibold" onClick={reset}>
          Try again
        </Button>
      </div>
    </PageShell>
  );
}
