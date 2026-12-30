import { PageShell } from "@/components/layout/PageShell";
import { FeedSkeleton } from "./FeedSkeleton";

export default function FeedLoading() {
  return (
    <PageShell maxWidth="md">
      <div className="mx-auto -mt-4 max-w-[31rem]">
        <div className="-mx-4 h-12 border-b border-border-default sm:mx-0" />
        <FeedSkeleton />
      </div>
    </PageShell>
  );
}
