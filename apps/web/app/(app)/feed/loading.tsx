import { PageShell } from "@/components/layout/PageShell";
import { FeedSkeleton } from "./FeedSkeleton";

export default function FeedLoading() {
  return (
    <PageShell maxWidth="md">
      <div className="mx-auto max-w-[34rem] md:max-w-none">
        <div className="skeleton mb-2 mt-2 h-20 w-64 rounded-sm sm:mt-4" />
        <FeedSkeleton />
      </div>
    </PageShell>
  );
}
