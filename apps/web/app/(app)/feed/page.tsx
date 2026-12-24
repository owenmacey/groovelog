import { Suspense } from "react";
import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { FeedContent } from "./FeedContent";
import { FeedSkeleton } from "./FeedSkeleton";

export const metadata: Metadata = { title: "Feed" };

export default function FeedPage() {
  return (
    <PageShell maxWidth="md">
      <div className="mx-auto max-w-[34rem] md:max-w-none">
        <Suspense fallback={<FeedSkeleton />}>
          <FeedContent />
        </Suspense>
      </div>
    </PageShell>
  );
}
