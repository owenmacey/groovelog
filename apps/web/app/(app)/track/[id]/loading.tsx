import { PageShell } from "@/components/layout/PageShell";
import { TrackSkeleton } from "./TrackSkeleton";

export default function TrackLoading() {
  return (
    <PageShell maxWidth="lg">
      <TrackSkeleton />
    </PageShell>
  );
}
